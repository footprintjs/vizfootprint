/**
 * Two numbers can be equal without identifying the same mark. Every test writes
 * real session records and obtains stored references through the public doors.
 */
import { describe, expect, it } from 'vitest';
import { vizAsTools } from '../../agent/index.js';
import { buildDashboard, buildDashboardAsync, layerAddress, type DashboardDef, type SourceAdapter } from '../../def/index.js';
import {
  currentNoteCitationGrant, observeNoteBookmarks, openOrderedHistory, readNoteCitation, restoreOrderedHistory,
  type InteractionSession, type NoteCitationAccess, type NoteCitationGrant
} from '../index.js';
import type { ProseRef } from '../../prose/index.js';
import type { Row } from '../../data/index.js';
import { SAVED_ROWS_LIMIT } from '../savedRows.js';
import { allCalculations } from '../../calculations/index.js';

const identity = { stream: 'latency', generation: '1', dataRevision: 'sample-1' };
const nodeRows = [{ id: 'n11', node: 'Node 11', p95: 1150 }, { id: 'n9', node: 'Node 9', p95: 800 }];
const ops = [{ id: 'c', op: 'Create', p95: 1150 }, { id: 'r', op: 'Read', p95: 630 }];
const layer = layerAddress('opChart', 'classes');
const def = (rows: readonly Row[] = nodeRows): DashboardDef => ({
  meta: { title: 'Latency' }, data: { nodes: { rows, key: 'id' }, ops: { rows: ops, key: 'id' } },
  actors: { nodeChart: { actor: 'user' }, opChart: { actor: 'user' } }, defaultTable: 'nodes',
  encodings: [{
    viewId: 'opChart', chartKind: 'bar', channels: ['x'],
    layers: [{ layerId: 'classes', table: 'ops', chartKind: 'bar', channels: ['x'], initial: { x: 'op' } }]
  }],
});
const create = (definition = def()) => buildDashboard(definition, { analyses: allCalculations }).createSession({ recordNoteCitations: true });
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
async function pick(s: InteractionSession, value: string | number | null = 'Node 11', viewId = 'nodeChart', field = 'node') {
  const r = await s.dispatch({ verb: 'select', viewId, field, value, cause });
  if (!r.ok || !r.commit) throw Error(JSON.stringify(r));
  return r.commit.id;
}
const text = 'Node 11 and Create both reached 1,150 µs.';
async function write(s: InteractionSession, refs: readonly ProseRef[] = []) {
  const result = await vizAsTools(s, { notes: true }).call('viz.note', { text, refs });
  if (!result.ok) throw Error(JSON.stringify(result));
  return s.log.records.at(-1)!.id;
}
const grantFor = (session: InteractionSession): NoteCitationGrant => ({
  session, reader: 'user', revision: 'sample',
  allows: (view, field) => (view === 'nodeChart' && field === 'node') || (view === layer && field === 'op'),
  allowsRows: (view, table, key) => key === 'id' && (view === 'nodeChart' ? table === 'nodes' : view === layer && table === 'ops'),
});
const access = (s: InteractionSession, override: Partial<NoteCitationGrant> = {}): NoteCitationAccess => {
  const grant = { ...grantFor(s), ...override };
  return { as: 'user', currentGrant: () => grant };
};
async function cite(s: InteractionSession, commit?: string) {
  return write(s, [{ span: [0, 7], commit: commit ?? await pick(s) }]);
}
const state = (s: InteractionSession) => JSON.stringify([s.log.records, s.cursor(), s.head, s.gaps(), s.bookmarks(), s.clausesFor(layer), s.clausesFor('nodeChart')]);

describe('focus a saved finding at the cited selection', () => {
  it('reopens two bookmarks on different tables, retaining their own rows, spans and addresses', async () => {
    const source = create();
    const history = openOrderedHistory(source, identity);
    const first = await pick(source);
    expect(source.bookmark('Node', first).ok).toBe(true);
    await pick(source, null);
    const second = await pick(source, 'Create', layer, 'op');
    expect(source.bookmark('Operation', second).ok).toBe(true);
    const note = await write(source, [{ span: [0, 7], bookmark: 'b1' }, { span: [12, 18], bookmark: 'b2' }]);
    expect(source.renameBookmark('Operation', 'Renamed').ok).toBe(true);
    await pick(source, 'Read', layer, 'op');
    const cp = await history.checkpoint();
    const { session } = await restoreOrderedHistory(create, identity, cp.body, cp.sha256);
    session.seek(first);
    expect(session.cursor()).toBe(first);
    const before = state(session);
    expect(await session.rowsAt(second)).toMatchObject({ ok: false, reason: 'other-table' });
    const common = { ok: true, noteCommitId: note, version: null };
    expect(await readNoteCitation(session, note, 0, access(session))).toEqual({
      ...common, commitId: first, refIndex: 0, span: [0, 7], viewId: 'nodeChart', field: 'node', table: 'nodes', rowIds: ['n11'],
    });
    expect(await readNoteCitation(session, note, 1, access(session))).toEqual({
      ...common, commitId: second, refIndex: 1, span: [12, 18], viewId: layer, field: 'op', table: 'ops', rowIds: ['c'],
    });
    expect(state(session)).toBe(before);
    expect(await readNoteCitation(session, note, 0, access(source))).toMatchObject({ reason: 'not-authorized' });
    await expect(restoreOrderedHistory(create, identity, cp.body + ' ', cp.sha256)).rejects.toThrow(/digest mismatch/);
    await expect(restoreOrderedHistory(create, { ...identity, dataRevision: 'other' }, cp.body, cp.sha256)).rejects.toThrow(/identity mismatch/);
    await expect(restoreOrderedHistory(() => create(def(nodeRows.slice(1))), identity, cp.body, cp.sha256)).rejects.toThrow(/fresh matching dashboard/);
  });

  it.each([
    ['checkpoint', 'nodes', 'archive', 'n11'],
    ['checkpoint', 'archive', 'nodes', 'old11'],
    ['replay', 'nodes', 'archive', 'n11'],
    ['replay', 'archive', 'nodes', 'old11'],
  ] as const)('refuses a %s that changes the effective point table from %s to %s', async (mode, from, to, id) => {
    const original = def();
    const data = { ...original.data, archive: { key: 'id', rows: [{ id: 'old11', node: 'Node 11', p95: 1150 }] } };
    const fresh = (defaultTable: string) => buildDashboard({ ...original, data }, { analyses: allCalculations }).createSession({ defaultTable, recordNoteCitations: true });
    const source = fresh(from);
    const history = openOrderedHistory(source, identity);
    const note = await cite(source);
    const cp = await history.checkpoint();
    const reopen = async (table: string) => {
      if (mode === 'checkpoint') return (await restoreOrderedHistory(() => fresh(table), identity, cp.body, cp.sha256)).session;
      const s = fresh(table);
      expect((await s.replay(source.log.records)).ok).toBe(true);
      return s;
    };
    // Both tables grant this field and contain the same label and value, but name different rows.
    const read = (s: InteractionSession) => readNoteCitation(s, note, 0, access(s, {
      allowsRows: (view, table, key) => view === 'nodeChart' && table === s.defaultTable && key === 'id',
    }));
    expect(await read(await reopen(from))).toMatchObject({ ok: true, table: from, rowIds: [id] });
    const changed = await reopen(to);
    expect(changed.revision).toBe(source.revision);
    expect(await read(changed)).toMatchObject({ ok: false, reason: 'unverified-source' });
    expect(changed.log.records[0]).toMatchObject({ pointSource: JSON.stringify([source.revision, from, from]) });
  });

  it('tracks changed targets across the dashboard even when another session makes the edit', async () => {
    const dashboard = buildDashboard(def(), { analyses: allCalculations });
    const s = dashboard.createSession(), other = dashboard.createSession();
    const id = await pick(s);
    const seen: string[] = [];
    const ignored = observeNoteBookmarks(s, () => { throw new Error('reader closed'); });
    const stop = observeNoteBookmarks(s, key => seen.push(key));
    expect(observeNoteBookmarks({ ...s } as InteractionSession, seen.push.bind(seen))).toBeUndefined();
    expect(s.bookmark('First', id).ok).toBe(true);
    const before = s.bookmarks()[0]!;
    expect(other.renameBookmark('First', 'Renamed').ok).toBe(true);
    expect(other.describeBookmark('Renamed', 'Additional context').ok).toBe(true);
    expect(seen).toEqual([before.id]);
    expect(other.forgetBookmark('Renamed').ok).toBe(true);
    expect(dashboard.restoreBookmarks([before]).restored).toEqual(['First']);
    expect(dashboard.restoreBookmarks([before]).restored).toEqual([]);
    expect(seen).toEqual([before.id, before.id, before.id]);
    stop!();
    ignored!();
    ignored!(); // unsubscribe is idempotent
    expect(other.forgetBookmark('First').ok).toBe(true);
    expect(seen).toHaveLength(3);
  });

  it('does not follow a forgotten bookmark id to a new target or disturb the other citation', async () => {
    const s = create();
    const first = await pick(s);
    expect(s.bookmark('Node', first).ok).toBe(true);
    await pick(s, null);
    const second = await pick(s, 'Create', layer, 'op');
    expect(s.bookmark('Operation', second).ok).toBe(true);
    const note = await write(s, [{ span: [0, 7], bookmark: 'b1' }, { span: [12, 18], bookmark: 'b2' }]);
    const read = (index: number) => readNoteCitation(s, note, index, access(s));
    expect(await read(0)).toMatchObject({ ok: true, commitId: first, rowIds: ['n11'] });
    const bookmark = s.bookmarks().find(b => b.id === 'b1')!;
    expect(s.forgetBookmark('Node').ok).toBe(false);
    s.seek(second);
    expect(s.forgetBookmark('Node').ok).toBe(true);
    expect(s.restoreBookmarks([{ ...bookmark, name: 'Moved', commitId: second }])).toMatchObject({
      restored: ['Moved'], refused: [], reidentified: [],
    });
    expect(s.head).toBe(note);
    const before = state(s);
    expect(await read(1)).toMatchObject({ ok: true, commitId: second, table: 'ops', rowIds: ['c'] });
    expect(await read(0)).toMatchObject({ ok: false, reason: 'unverified-source' });
    expect(s.log.records.at(-1)).toMatchObject({ bookmarkTargets: { b1: first, b2: second } });
    expect(state(s)).toBe(before);
  });

  it('never backfills an unbound legacy point on replay, and still checks access first', async () => {
    const legacy = buildDashboard(def(), { analyses: allCalculations }).createSession();
    const note = await cite(legacy);
    expect(legacy.log.records[0]).not.toHaveProperty('pointSource');
    const s = create();
    expect((await s.replay(legacy.log.records)).ok).toBe(true);
    expect(await readNoteCitation(s, note, 0, access(s, { allows: () => false }))).toMatchObject({ reason: 'not-authorized' });
    expect(await readNoteCitation(s, note, 0, access(s))).toMatchObject({ ok: false, reason: 'unverified-source' });
  });

  it('refuses a legacy bookmark even when its point is bound and a direct reference still resolves', async () => {
    const source = create();
    const first = await pick(source);
    const legacy = buildDashboard(def(), { analyses: allCalculations }).createSession();
    expect((await legacy.replay(source.log.records)).ok).toBe(true);
    expect(legacy.bookmark('Node', first).ok).toBe(true);
    const note = await write(legacy, [{ span: [0, 7], bookmark: 'b1' }]);
    expect(legacy.log.records.at(-1)).not.toHaveProperty('bookmarkTargets');
    const s = create();
    expect((await s.replay(legacy.log.records)).ok).toBe(true);
    expect(s.restoreBookmarks(legacy.bookmarks()).restored).toEqual(['Node']);
    const direct = await cite(s, first);
    expect(await readNoteCitation(s, direct, 0, access(s))).toMatchObject({ ok: true, rowIds: ['n11'] });
    expect(await readNoteCitation(s, note, 0, access(s))).toMatchObject({ ok: false, reason: 'unverified-source' });
  });

  it('reads the stored title and body at their own commits, without reviving a cleared title', async () => {
    const s = create();
    const at = await pick(s);
    const body = await cite(s, at);
    const title = await s.dispatch({
      verb: 'describe', viewId: 'note:n1', slot: 'title',
      record: { text: 'Latency at Node 11', refs: [{ span: [11, 18], commit: at }], author: { kind: 'human' } }, cause
    });
    if (!title.ok || !title.commit) throw Error(JSON.stringify(title));
    const cleared = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'title', record: null, cause });
    if (!cleared.ok || !cleared.commit) throw Error(JSON.stringify(cleared));
    const read = (id: string) => readNoteCitation(s, id, 0, access(s));
    expect(await read(cleared.commit.id)).toMatchObject({ reason: 'no-ref' });
    expect(await read(title.commit.id)).toMatchObject({ ok: true, span: [11, 18], rowIds: ['n11'] });
    expect(await read(body)).toMatchObject({ ok: true, span: [0, 7], rowIds: ['n11'] });
  });

  it('reads a keyed column where its act landed even with the cursor before that act', async () => {
    const s = create({
      ...def(), analyses: {
        score: {
          builtin: 'keyedColumn', table: 'nodes', name: 'score', values: [['n11', 7], ['n9', 3]],
        }
      }
    });
    const start = await pick(s);
    expect((await s.declareAnalysis('score', { cause })).materialized).toEqual(['score']);
    const note = await cite(s, await pick(s, 7, 'nodeChart', 'score'));
    s.seek(start);
    const before = state(s);
    const policy = access(s, { allows: (view, field) => view === 'nodeChart' && field === 'score' });
    expect(await readNoteCitation(s, note, 0, policy)).toMatchObject({ ok: true, rowIds: ['n11'] });
    expect(state(s)).toBe(before);
  });

  it('rejects non-note commits, vanished refs, saved logic and positions outside the note path', async () => {
    const s = create();
    const at = await pick(s);
    const first = await pick(s, 'Node 9');
    expect(s.bookmark('Other branch', first).ok).toBe(true);
    s.seek(at);
    const alt = await pick(s);
    expect(s.saveSelection('saved', { live: 'all' }).ok).toBe(true);
    const note = await write(s, [{ span: [0, 7], saved: 'p1' }, { span: [12, 18], bookmark: 'b1' }]);
    const read = (id: string, i = 0) => readNoteCitation(s, id, i, access(s));
    for (const id of ['absent', at, alt]) expect(await read(id)).toMatchObject({ reason: 'not-held' });
    for (const i of [-1, 0.5, 2]) expect(await read(note, i)).toMatchObject({ reason: 'no-ref' });
    expect(await read(note)).toMatchObject({ reason: 'no-position' });
    expect(await read(note, 1)).toMatchObject({ reason: 'not-ancestor' });
    expect(await read(await write(s))).toMatchObject({ reason: 'no-ref' });
  });

  it('does not treat a clear or multiple active conditions as an isolated point', async () => {
    const s = create();
    await pick(s);
    const both = await cite(s, await pick(s, 'Create', layer, 'op'));
    expect(await readNoteCitation(s, both, 0, access(s))).toMatchObject({ reason: 'ambiguous' });
    const clear = await cite(s, await pick(s, null));
    expect(await readNoteCitation(s, clear, 0, access(s))).toMatchObject({ reason: 'not-point' });
  });

  it.each([
    ['missing', nodeRows.slice(1)],
    ['unavailable', [{ node: 'Node 11', p95: 1150 }]],
    ['ambiguous', [nodeRows[0]!, { id: 'other', node: 'Node 11' }]],
    ['ambiguous', [nodeRows[0]!, { id: 'n11', node: 'Node 9' }]],
    ['ambiguous', [{ id: 1, node: 'Node 11' }, { id: '1', node: 'Node 9' }]],
    ['ambiguous', [{ id: '', node: 'Node 11' }]],
    ['too-many', Array.from({ length: SAVED_ROWS_LIMIT + 1 }, (_, i) => ({ id: String(i), node: 'Node ' + String(i) }))],
  ] as const)('refuses an unverifiable row (%s)', async (reason, rows) => {
    const s = create(def(rows));
    expect(await readNoteCitation(s, await cite(s), 0, access(s))).toMatchObject({ ok: false, reason });
  });

  it('requires declared identity and ignores positional ids', async () => {
    const original = def();
    const s = create({ ...original, data: { ...original.data, nodes: { rows: nodeRows } } });
    expect(await readNoteCitation(s, await cite(s), 0, access(s))).toMatchObject({ reason: 'no-key' });
  });

  it('uses the exact text of a key picked directly, independent of the displayed number', async () => {
    const s = create(def([{ id: '011', node: 'Node 11', p95: 1150 }, { id: 11, node: 'Other', p95: 1150 }]));
    const note = await cite(s, await pick(s, '011', 'nodeChart', 'id'));
    const policy = access(s, { allows: (view, field) => view === 'nodeChart' && field === 'id' });
    expect(await readNoteCitation(s, note, 0, policy)).toMatchObject({ ok: true, field: 'id', rowIds: ['011'] });
  });

  it.each(['field', 'rows', 'revision', 'reader'] as const)('withholds a pending result after %s authority changes', async what => {
    const s = create(), note = await cite(s);
    let active = true;
    const grant = {
      ...grantFor(s),
      allows: () => active || what !== 'field',
      allowsRows: () => active || what !== 'rows',
    };
    const read = () => readNoteCitation(s, note, 0, { as: 'user', currentGrant: () => grant });
    expect(await read()).toMatchObject({ ok: true, rowIds: ['n11'] });
    const pending = read();
    active = false;
    if (what === 'revision') grant.revision = 'superseded';
    if (what === 'reader') grant.reader = 'agent';
    expect(await pending).toEqual({ ok: false, reason: 'not-authorized', rejected: 'The current grant does not allow this citation.' });
  });

  it('preflights an exact reader without conferring permission to disclose a row', () => {
    const s = create();
    const grant = { ...grantFor(s), revision: 'a'.repeat(128), allowsRows: () => false };
    const policy = { as: 'user' as const, currentGrant: () => grant };
    expect(currentNoteCitationGrant(s, policy)).toBe(grant);
    expect(currentNoteCitationGrant(create(), policy)).toBeUndefined();
    expect(currentNoteCitationGrant(s, { ...policy, as: 'invalid' as 'user' })).toBeUndefined();
    expect(currentNoteCitationGrant(s, access(s, { revision: 'b'.repeat(129) }))).toBeUndefined();
  });

  it('checks the exact active actor, current policy object and grants for field and keyed table', async () => {
    const s = create(), note = await cite(s);
    const denied = async (policy: NoteCitationAccess) => {
      expect(await readNoteCitation(s, note, 0, policy)).toEqual({ ok: false, reason: 'not-authorized', rejected: 'The current grant does not allow this citation.' });
    };
    for (const revision of ['', 'x'.repeat(129), 5 as unknown as string]) await denied(access(s, { revision }));
    await denied(access(s, { reader: 'agent' }));
    await denied(access(s, { allows: () => false }));
    await denied(access(s, { allows: () => { throw Error('permission service unavailable') } }));
    await denied(access(s, { allowsRows: () => false }));
    await denied({ as: 'user', currentGrant: () => undefined });
    await denied({ as: 'user', currentGrant: () => grantFor(s) });
    await denied({ as: 'user', currentGrant: () => { throw Error('withdrawn') } });
    await denied({ ...access(s), as: 'unknown' as 'user' });
    const fake = { ...s } as InteractionSession;
    expect(await readNoteCitation(fake, note, 0, access(fake))).toMatchObject({ reason: 'not-authorized' });
    let current = grantFor(s);
    const late = readNoteCitation(s, note, 0, { as: 'user', currentGrant: () => current });
    current = grantFor(s);
    expect(await late).toMatchObject({ reason: 'not-authorized' });
    const moved = readNoteCitation(s, note, 0, access(s));
    s.seek(s.log.records[0]!.id);
    expect(await moved).toMatchObject({ reason: 'version-moved' });
  });

  it.each([true, false])('reads the original version or refuses replacement, growing=%s', async growing => {
    let version = 1;
    const source: SourceAdapter = {
      via: 'http', open: async () => ({
        capabilities: { live: false, pushdown: false as const },
        snapshot: async () => ({ rows: version === 1 ? nodeRows : [...nodeRows, { id: 'late', node: 'Node 11', p95: 1200 }], version: 'v' + version, retrievedAt: 'now' }),
        close: async () => { },
      })
    };
    const original = def();
    const dash = await buildDashboardAsync({
      ...original, data: {
        ...original.data, nodes: {
          key: 'id', source: {
            format: 'rows', via: 'http', at: 'https://fixture.test/rows', ...(growing ? { arrival: 'growing' as const } : {})
          }
        }
      }
    }, { analyses: allCalculations, sources: [source] });
    const s = dash.createSession({ recordNoteCitations: true }), note = await cite(s);
    const read = () => readNoteCitation(s, note, 0, access(s));
    expect(await read()).toMatchObject({ ok: true, rowIds: ['n11'], version: 'v1' });
    version++;
    await dash.refresh();
    expect(await read()).toMatchObject(growing ? { ok: true, rowIds: ['n11'], version: 'v1', extent: 2 } : { ok: false, reason: 'data-replaced' });
  });
});
