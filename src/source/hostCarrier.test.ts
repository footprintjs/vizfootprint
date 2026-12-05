// Case                       | Before                   | Host carrier
// Table or resource           | unknown via              | host adapter receives its declaration
// Synchronous external build  | unknown via              | directs the caller to the async builder
// Same or changed version     | cannot open              | conditional read or journaled refresh
// Different rows or locator   | must inline or relabel   | rows change data version, locator changes revision
// Missing adapter or locator  | unknown via              | actionable refusal before reading
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, buildDashboardAsync, type DashboardDef, type SourceAdapter } from '../def/index.js';
import { vizAsTools } from '../agent/index.js';
import { MAX_TEXT_LENGTH } from '../name/index.js';

const retrievedAt = '2026-01-01T00:00:00.000Z';
const capabilities = { live: false, pushdown: false } as const;
const defFor = (at: unknown): DashboardDef => ({
  actors: { pick: { actor: 'user' } },
  data: { items: { source: { via: 'host', format: 'rows', at }, key: 'id' } },
});
const resourceFor = (at: unknown): DashboardDef => ({
  actors: {}, data: { items: { rows: [] } }, resources: { note: { via: 'host', format: 'text', at } },
});

function fixture() {
  let version = 'one';
  let rows = [{ id: 'a', text: 'first' }];
  const reads: (string | undefined)[] = [];
  const opened: unknown[] = [];
  const close = vi.fn(async () => {});
  const adapter: SourceAdapter = {
    via: 'host',
    async open(decl) {
      opened.push(decl.at);
      return { capabilities, close, async snapshot(options) {
        reads.push(options?.sinceVersion);
        return options?.sinceVersion === version ? { unchanged: true, version } : { rows, version, retrievedAt };
      } };
    },
    async openResource(decl) {
      opened.push(decl.at);
      return { capabilities, close, async snapshot() {
        return { format: 'text' as const, body: 'saved text', version: 'note-one', retrievedAt };
      } };
    },
  };
  return { adapter, reads, opened, close, replace(next: typeof rows) { rows = next; version = 'two'; } };
}

describe('host-owned table and resource carrier', () => {
  it('opens both locators, serves their carrier, and preserves the version on earlier commits', async () => {
    const host = fixture();
    const at = { kind: 'file', id: 'local-1' };
    const definition = { ...defFor(at), resources: resourceFor('note-1').resources };
    const dash = await buildDashboardAsync(definition, { sources: [host.adapter] });
    expect(host.opened).toEqual(['note-1', at]);
    expect(dash.resource('note')).toMatchObject({ format: 'text', body: 'saved text' });
    const session = dash.createSession({ as: 'user' });
    const pick = await session.dispatch({ verb: 'select', viewId: 'pick', field: 'id', value: 'a',
      cause: { requestedBy: 'user', computedBy: 'user' } });
    expect(pick.ok && pick.commit?.data).toEqual({ items: 'one' });
    expect((await dash.refresh(['items'])).tables.items).toEqual({ unchanged: true, version: 'one' });
    host.replace([{ id: 'b', text: 'second' }]);
    expect((await dash.refresh(['items'])).tables.items).toMatchObject({ changed: true, from: 'one', to: 'two' });
    expect(host.reads).toEqual([undefined, 'one', 'one']);
    expect(host.close).toHaveBeenCalledTimes(4);
    expect(dash.journal()).toHaveLength(2);
    expect(dash.journal()[1]?.tables.items).toMatchObject({ from: 'one', to: 'two' });
    expect(pick.ok && pick.commit?.data).toEqual({ items: 'one' });
    expect(dash.sources.items).toMatchObject({ via: 'host', version: 'two' });
    expect(dash.resources.note).toMatchObject({ via: 'host', version: 'note-one' });
    const port = vizAsTools(dash.createSession({ as: 'agent' }), { as: 'agent' });
    expect(await port.call('viz.whats_here', {})).toMatchObject({
      sources: { items: { via: 'host', version: 'two' } }, resources: { note: { via: 'host' } },
    });
  });

  it('names the declaration even when returned rows exceed the canonical text limit', async () => {
    const host = fixture();
    const build = (id: string) => buildDashboardAsync(defFor({ kind: 'file', id }), { sources: [host.adapter] });
    const small = await build('a');
    const text = 'x'.repeat(65536);
    const rows = Array.from({ length: MAX_TEXT_LENGTH / text.length + 1 }, (_, i) => ({ id: String(i), text }));
    host.replace(rows);
    const large = await build('a');
    expect(large.sources.items).toMatchObject({ version: 'two', rows: rows.length });
    expect(large.revision).toBe(small.revision);
    expect((await build('b')).revision).not.toBe(small.revision);
  });

  for (const [label, create, path] of [
    ['table', defFor, 'data["items"].source.at'],
    ['resource', resourceFor, 'resources["note"].at'],
  ] as const) {
    it(label + ' keeps a named plain locator stable across later reads', async () => {
      const host = fixture();
      const id = { value: 'original' };
      const locator = Object.freeze({ id, same: id });
      const dashboard = await buildDashboardAsync(create(locator), { sources: [host.adapter] });
      expect(Reflect.set(id, 'value', 'different')).toBe(false);
      await dashboard.refresh();
      expect(host.opened).toEqual([locator, locator]);
      expect(id.value).toBe('original');
    });
    it(label + ' directs synchronous callers to the existing async entry', () => {
      expect(() => buildDashboard(create('opaque'))).toThrow('via host — build it with buildDashboardAsync');
    });
    it(label + ' asks for the host adapter when none was supplied', async () => {
      await expect(buildDashboardAsync(create('opaque'))).rejects.toMatchObject({
        reason: 'no-adapter', message: expect.stringContaining('pass your own host adapter in `sources`'),
      });
    });
    it(label + ' requires a locator, accepts falsy locators and refuses noncanonical data before open', async () => {
      const host = fixture();
      const missing = create('remove');
      const decl = missing.data.items!.source ?? missing.resources!.note!;
      Reflect.deleteProperty(decl, 'at');
      await expect(buildDashboardAsync(missing, { sources: [host.adapter] })).rejects.toThrow(path);
      for (const at of [undefined, { nested: new Map() }, { nested: () => 1 }]) {
        await expect(buildDashboardAsync(create(at), { sources: [host.adapter] })).rejects.toThrow(path);
      }
      expect(host.opened).toEqual([]);
      for (const at of [null, 0, false, '']) await buildDashboardAsync(create(at), { sources: [host.adapter] });
      expect(host.opened).toEqual([null, 0, false, '']);
    });
  }

  it('seals a deeply nested locator through a shallow-frozen ancestor before the adapter opens it', async () => {
    const host = fixture();
    const leaf = { key: 'original' };
    let at: unknown = leaf;
    for (let i = 0; i < 5_000; i++) at = [at];
    const locator = Object.freeze({ at });
    await buildDashboardAsync(defFor(locator), { sources: [host.adapter] });
    expect(host.opened[0]).toBe(locator);
    expect(Reflect.set(leaf, 'key', 'changed')).toBe(false);
  });

  it('refuses a hidden locator or an accessor before the adapter can receive a different declaration', async () => {
    const host = fixture();
    const read = vi.fn(() => 'a different locator');
    for (const prop of [{ value: 'hidden', enumerable: false }, { get: read, enumerable: true }]) {
      const definition = defFor('original');
      Object.defineProperty(definition.data.items!.source!, 'at', prop);
      await expect(buildDashboardAsync(definition, { sources: [host.adapter] })).rejects.toThrow('data["items"].source.at');
    }
    expect(read).not.toHaveBeenCalled();
    expect(host.opened).toEqual([]);
  });
});
