import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, buildDashboardAsync, validateDashboardDef, type DashboardDef, type SourceAdapter } from '../def/index.js';

const table = (at: unknown): DashboardDef => ({
  actors: {}, data: { records: { source: { via: 'host', format: 'rows', at } } },
});
const resource = (at: unknown): DashboardDef => ({
  actors: {}, data: { records: { rows: [] } }, resources: { report: { via: 'host', format: 'text', at } },
});
function observer() {
  const read = vi.fn((value: unknown) => JSON.stringify(value));
  const handle = { capabilities: { live: false, pushdown: false } as const, close: async () => {} };
  const stamp = { version: '1', retrievedAt: '2026-01-01T00:00:00Z' };
  const adapter: SourceAdapter = {
    via: 'host',
    async open(decl) {
      read(decl.at);
      return { ...handle, snapshot: async () => ({ ...stamp, rows: [] }) };
    },
    async openResource(decl) {
      read(decl.at);
      return { ...handle, snapshot: async () => ({ ...stamp, format: 'text' as const, body: 'report' }) };
    },
  };
  return { adapter, read };
}

for (const [label, create, path] of [
  ['table', table, 'data["records"].source.at'],
  ['resource', resource, 'resources["report"].at'],
] as const) {
  describe(label + ' host locator', () => {
    const dynamicFields = [
      ['a mutable date', () => ({ route: { day: new Date('2026-12-01T00:00:00Z') } })],
      ['a custom serializer', (field: () => string) => ({ route: { toJSON: field } })],
      ['a nested getter', (field: () => string) => ({ routes: [Object.defineProperty({}, 'day', { get: field, enumerable: true })] })],
      ['an array getter', (field: () => string) => ({ routes: Object.defineProperty(['a'], '0', { get: field, enumerable: true }) })],
    ] as const;
    it.each(dynamicFields)('refuses %s before either builder opens the carrier', async (_kind, make) => {
      const { adapter, read } = observer();
      const field = vi.fn(() => '2026-12-01');
      const at = make(field);
      expect(() => buildDashboard(create(at))).toThrow(path);
      await expect(buildDashboardAsync(create(at), { sources: [adapter] })).rejects.toThrow(path);
      expect(field).not.toHaveBeenCalled();
      expect(read).not.toHaveBeenCalled();
    });

    it('keeps a plain calendar locator fixed on initial open and refresh', async () => {
      const { adapter, read } = observer();
      const calendar = new Date('2026-12-01T00:00:00Z');
      const route = { day: calendar.toISOString() };
      const at = { routes: Object.freeze([route]) };
      const dashboard = await buildDashboardAsync(create(at), { sources: [adapter] });
      const revision = dashboard.revision;
      calendar.setUTCDate(2);
      expect(Reflect.set(route, 'day', calendar.toISOString())).toBe(false);
      await dashboard.refresh();
      expect(read.mock.results.map(result => result.value)).toEqual(Array(2).fill('{"routes":[{"day":"2026-12-01T00:00:00.000Z"}]}'));
      expect(dashboard.revision).toBe(revision);
    });
  });
}

describe('the immutable plain-data boundary', () => {
  it('refuses fields outside the named object or array and preserves the locator path', async () => {
    const { adapter, read } = observer();
    const sparse = Array(1);
    const outOfRange = Object.assign(Array(1), { '4294967295': 'extra' });
    const extra = Object.assign(Array(1), { extra: 1 });
    const cases = [
      sparse, outOfRange, extra, { [Symbol('field')]: 1 },
      Object.defineProperty({}, 'hidden', { value: 1 }), new (class extends Array<string> {})(),
    ];
    for (const field of cases) {
      await expect(buildDashboardAsync(table({ field }), { sources: [adapter] })).rejects.toThrow('data["records"].source.at');
    }
    expect(read).not.toHaveBeenCalled();
  });

  it('leaves the input writable after standalone validation and pins it before naming other fields', async () => {
    const { adapter, read } = observer();
    const route = Object.assign(Object.create(null), { id: 'a' });
    const def = { ...table(route), meta: { get label() { Reflect.set(route, 'id', 'late'); return 'report'; } } };
    expect(validateDashboardDef(def)).toEqual([]);
    expect(Reflect.set(route, 'id', 'admitted')).toBe(true);
    const dashboard = await buildDashboardAsync(def, { sources: [adapter] });
    await dashboard.refresh();
    expect(read.mock.results.map(result => result.value)).toEqual(['{"id":"admitted"}', '{"id":"admitted"}']);
    const twin = await buildDashboardAsync({ ...table({ id: 'admitted' }), meta: { label: 'report' } }, { sources: [adapter] });
    expect(dashboard.revision).toBe(twin.revision);
  });

  it('refuses a locator which cannot be sealed before opening the adapter', async () => {
    const { adapter, read } = observer();
    const value = new Proxy({ id: 1 }, { preventExtensions() { throw 'unavailable'; } });
    await expect(buildDashboardAsync(resource(value), { sources: [adapter] })).rejects.toThrow('resources["report"].at');
    expect(read).not.toHaveBeenCalled();
  });
});
