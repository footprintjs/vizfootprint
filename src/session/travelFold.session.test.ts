/**
 * WHAT A TRAVEL IS FOLDED OVER — the engine's part of a relation travel
 * (`session.ts` · `foldTravel`) is one fold per landing commit and near
 * column, read off the record (the clause the commit landed, the columns at
 * that commit), and a position reads it over the rows THAT POSITION names
 * (`./nearFold.ts` · `nearAt`: its commit's extent, every landed row at the
 * head). So the walk, a seek and a replay of the exported log give one
 * position one set. `./travelReplay.session.test.ts` holds the reading side and the
 * generated property; this file pins each input of the fold.
 *
 * | case | before this fix | after (live and replayed) |
 * |---|---|---|
 * | E1 a growing table: brush, rows arrive, brush at the head, seek back, brush there (a branch) | live R~L 2 rows (folded over the cursor's 4 rows); replay 4 rows (the commit's 6) | 4 rows on both: read over the 6 rows its commit names |
 * | E2 the same log read at every commit, synchronously and after an engine-side door | differs at the branch | equal at every commit |
 * | E3 a brush at the head, then rows arrive with no commit, then a later commit | live, after an engine-side door: folded over all 6; replay: all 6 | at the head and at the later commit (stamped 6): the 6 rows; at the brush's own commit (stamped 4): its 4 rows — live and replayed |
 * | E4 the consumer table re-lands after the fold reached a later commit; a door at the brush | — | folded again from zero, still reaching the later commit: a synchronous read there keeps the 6-row answer, live and replayed |
 * | E5 a log whose commits name no extent, replayed onto a growing table; a row arrives, a door at the head; the same log on a dashboard with no relation | — | every position reads every landed row; the door extends the fold and the head holds the new row; nothing travels, nothing asked |
 * | E6 an act from a commit behind the head after rows arrived | — | the act's door folds for the new head (every landed row), not for the cursor |
 * | E7 one scan per reply: a door at the head counts at every stamp on its own lineage; a commit on another branch, stamped between two kept counts, is read synchronously | live (1b82af4): three values beside a count of two rows | the lineage reads exactly, as the replay; the other branch serves the earlier kept position's values AND count (the window), then after a door there the exact answer — never a mix; a later door at the head scans again and keeps the count that door made |
 * | E8 a brush on a formula column of a growing source; a refresh drops the formula, the formula is defined again (it selects nothing) | live (1b82af4): no values beside a count of 2 kept from the earlier scan | live: no values and 0 rows at every position — every count rebuilt from the scan its values come from. Pinned, NOT fixed: the replay folds the brush at its own commit's columns and serves it untravelled (`e48375f` on) |
 * | E10 a brush, rows arrive, a pick on R~L, more rows, then ONE clear of both (`leave` edge); once as a clear, once as a clear that makes room (`replacedBy`) | — | a clear remembers the brush, so its fold reaches the clear-all's stamp (6); one that makes room forgets it, so it stops at its last live stamp (5) — the walk as the replay (white-box) |
 * | E9 a brush, rows arrive, a later commit, more rows, then a second brush on the same chart replaces the first | the walk's door for the second brush folded the first over the new head too | the first is folded exactly to its last in-force stamp (5), the second to its own (6) — the walk as the replay (white-box: `travelledByCommit`) |
 * | N1 a source table with two relations on two near columns | travels on both | travels on both (pinned: folding one near column fails it) |
 * | F1 a brush on a column a formula landed on the source, then a replay | equal | equal (pinned: a replay that folds before it re-performs the formula fails it) |
 * | P1 the last landing is on a branch the head is not on; replay, seek there | — | the walk's set (the pass folds the last landing too) |
 * | P2 one formula name, defined two ways on two branches; a brush on it; replay, seek to the brush | — | the walk's set (each landing is folded at its own commit's columns) |
 * | P3 the log ends on a landing; a host listens on the selection port while a replay publishes | — | the listener reads the walk's set (the pass folds the last record before publication) |
 * | P4 one brush landed twice on a growing table, at stamps 4 and 6, then another brush; replay | — | each landing gets its own fold (the pass reuses a fold only for the same clause AND extent): the second reads k2…k5, the first k2, k3 — the walk's sets |
 * | P5 one formula name defined, brushed, defined again another way, brushed with the same clause, then another brush; replay | — | the two landings ask two questions (the formula's slot is part of the reuse key): each position reads the walk's set |
 * | P6 a refresh lands DURING a replay, between two landings of one clause (not growing), the second then replaced | — | the second landing is folded at the new versions, over the new rows (the data versions are part of the reuse key) |
 * | M1 the travel is worked out once per position and reused; then a refresh lands a `units` column on the consumer's table | — | the next synchronous read judges the clause on that column (the reuse is keyed by the data versions) |
 * | W1 brush 1, brush 2, a refresh that moves `k`, an engine-side door at the tip, then a seek back to brush 1 | — | the window, as stated: a synchronous read serves brush 1's set over the old rows (a door folds again only the selections live where it runs) and a replay serves the new; an engine-side door at brush 1 ends it, and both agree |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import { serializeLog } from '../log/index.js';
import { clearAllAction, type DispatchAction, type InteractionSession } from './index.js';
import { allCalculations } from '../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
type Row = Record<string, unknown>;

/** A carrier over rows the test moves; each move is a new version, read by `dash.refresh`. */
function carrierOf(first: Record<string, readonly Row[]>): { readonly carrier: SourceAdapter; readonly land: (table: string, rows: readonly Row[]) => void } {
  const current: Record<string, { rows: readonly Row[]; version: number }> = Object.fromEntries(Object.entries(first).map(([t, rows]) => [t, { rows, version: 1 }]));
  const carrier: SourceAdapter = {
    via: 'http',
    open: async (_decl, ctx) => ({
      capabilities: { live: false, pushdown: false as const },
      snapshot: async () => ({ rows: current[ctx.table]!.rows.map((r) => ({ ...r })), version: `v${current[ctx.table]!.version}`, retrievedAt: 'now' }),
      close: async () => {},
    }),
  };
  return { carrier, land: (table, rows) => { current[table] = { rows, version: current[table]!.version + 1 }; } };
}

const brush = (range: [number, number]): DispatchAction => ({ verb: 'filter', viewId: 'A', field: 'units', range, cause });
async function act(s: InteractionSession, a: DispatchAction): Promise<string> {
  const r = await s.dispatch(a);
  expect(r.ok, JSON.stringify(r)).toBe(true);
  return s.cursor()!;
}
const travelledKeys = (s: InteractionSession): unknown => s.clausesFor('R~L').map((c) => (c.via !== undefined ? c.clause : `${c.clause.kind} (not travelled)`));
async function layerRows(s: InteractionSession): Promise<unknown> {
  const q = await s.viewQuery({ viewId: 'R~L' });
  return q.ok ? q.rows.map((r) => r['k']) : q;
}

// ── E: a growing table ──────────────────────────────────────────────────────

const FIRST: readonly Row[] = [{ id: 'a', units: 12, k: 'k1' }, { id: 'b', units: 30, k: 'k2' }, { id: 'c', units: 7, k: 'k1' }, { id: 'd', units: 22, k: 'k3' }];
const MORE: readonly Row[] = [{ id: 'e', units: 25, k: 'k4' }, { id: 'f', units: 26, k: 'k5' }];

/** `sales` is the default table, served by a `growing` source; a layer R~L over `regions`; `sales.k → regions.k`. */
function growingDef(): DashboardDef {
  return {
    meta: { title: 'growing travel' },
    data: {
      sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales', arrival: 'growing' }, key: 'id' },
      regions: { rows: ['k1', 'k2', 'k3', 'k4', 'k5'].map((k, i) => ({ k, zone: `Z${i}` })), key: 'k' },
    },
    defaultTable: 'sales',
    actors: { A: { actor: 'user' }, R: { actor: 'user' } },
    encodings: [
      { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'units' } },
      { viewId: 'R', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'L', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' } }] },
    ],
    links: [{ source: 'A', kind: 'interval', target: 'R~L', response: 'filter' }],
    linkDefault: 'none',
    relations: [{ from: { table: 'sales', column: 'k' }, to: { table: 'regions', column: 'k' } }],
  } as unknown as DashboardDef;
}

describe('E a growing table: a travel is folded over the rows its own commit names', () => {
  it('E1/E2 brush, rows arrive, brush at the head, seek back, brush there: the branch travels the 6 rows it was stamped with, live and replayed, at every commit', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const b1 = await act(s, brush([0, 15]));
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    await act(s, brush([5, 15]));
    s.seek(b1);
    const b3 = await act(s, brush([20, 40]));
    expect(s.log.records.find((r) => r.id === b3)?.extents).toEqual({ sales: 6 });
    // the walk, straight after the act: b, d, e and f are under the brush, so k2…k5 travel
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
    expect(await layerRows(s)).toEqual(['k2', 'k3', 'k4', 'k5']);

    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const rec of s.log.records) {
      s.seek(rec.id);
      f.seek(rec.id);
      expect(travelledKeys(f), `synchronous, at ${rec.id}`).toEqual(travelledKeys(s));
      expect(await layerRows(f), `viewQuery, at ${rec.id}`).toEqual(await layerRows(s));
      await Promise.all([s.overview(), f.overview()]);
      expect(travelledKeys(f), `after an engine-side door, at ${rec.id}`).toEqual(travelledKeys(s));
    }
    s.seek(b1);
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k1'] }]); // the first brush, over its own 4 rows
  });

  it('E3 a brush at the head, then rows arrive with no commit: the travel holds them from the first position whose extent does — the head and a later commit — and the brush\'s own commit keeps its 4 rows, live and replayed', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const b = await act(s, brush([20, 40]));
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3'] }]);
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    await s.overview(); // an engine-side door folds the moved version again
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]); // the head names every landed row
    expect(await layerRows(s)).toEqual(['k2', 'k3', 'k4', 'k5']);
    // a later commit (an edge the travel does not use), stamped with the 6 rows; then one more so it is not the head
    const later = await act(s, { verb: 'link', source: 'R~L', kind: 'point', target: 'A', response: 'highlight', cause });
    await act(s, { verb: 'link', source: 'R~L', kind: 'point', target: 'A', response: 'none', cause });
    expect(s.log.records.find((r) => r.id === b)?.extents).toEqual({ sales: 4 });
    expect(s.log.records.find((r) => r.id === later)?.extents).toEqual({ sales: 6 });
    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const [at, keys] of [[b, ['k2', 'k3']], [later, ['k2', 'k3', 'k4', 'k5']]] as const) {
      s.seek(at);
      f.seek(at);
      expect(travelledKeys(s), `live, at ${at}`).toEqual([{ kind: 'match', field: 'k', values: keys }]);
      expect(travelledKeys(f), `replayed, at ${at}`).toEqual(travelledKeys(s));
      expect(await layerRows(s), `viewQuery, at ${at}`).toEqual(keys);
      expect(await layerRows(f)).toEqual(keys);
      expect(s.clausesFor('R~L')[0]?.via?.rows, `the rows under the brush there, at ${at}`).toBe(keys.length);
    }
  });
});

describe('E a growing table: how far a fold reaches, and when it is folded again', () => {
  const REGION_ROWS: readonly Row[] = ['k1', 'k2', 'k3', 'k4', 'k5'].map((k, i) => ({ k, zone: `Z${i}` }));
  /** `growingDef`, with `regions` served by a source too, so its rows can re-land. */
  const bothServed = (): DashboardDef => {
    const d = growingDef() as unknown as { data: Record<string, unknown> };
    return { ...d, data: { ...d.data, regions: { source: { format: 'rows', via: 'http', at: 'https://example.test/regions' }, key: 'k' } } } as unknown as DashboardDef;
  };

  it('E4 the CONSUMER table re-lands: the fold is folded again from zero, and still reaches the later commit it reached, live and replayed', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST, regions: REGION_ROWS });
    const d = bothServed();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const b = await act(s, brush([20, 40]));
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    const later = await act(s, { verb: 'link', source: 'R~L', kind: 'point', target: 'A', response: 'highlight', cause }); // stamped 6
    await s.overview(); // the head reads every landed row: the fold reaches 6
    land('regions', REGION_ROWS);
    await dash.refresh(['regions']);
    s.seek(b);
    await s.overview(); // a door at the brush: another table moved, so the fold starts again — and reaches as far as it did
    s.seek(later);
    expect(travelledKeys(s), 'a synchronous read at the later commit, no door there').toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const at of [b, later]) {
      s.seek(at);
      f.seek(at);
      expect(travelledKeys(f), `at ${at}`).toEqual(travelledKeys(s));
    }
  });

  it('E6 an act from a commit behind the head, after rows arrived: its door folds for the commit it lands (the new head, every landed row), not for the cursor it stood on', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const b = await act(s, brush([20, 40]));
    await act(s, { verb: 'link', source: 'R~L', kind: 'point', target: 'A', response: 'highlight', cause });
    s.seek(b); // behind the head: this position names 4 rows
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    await act(s, { verb: 'select', viewId: 'R~L', field: 'zone', value: 'Z1', cause }); // a new branch, its head stamped 6
    expect(travelledKeys(s), 'a synchronous read straight after the act').toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
  });

  it('E5 a log whose commits name no extent, replayed onto a growing table: those positions read every landed row, and a door at the head extends the fold over them; a table no relation touches asks nothing', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    await act(s, brush([20, 40]));
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    await act(s, brush([20, 40]));
    // stamped with an EMPTY map: the log keeps no extent then (a record with none at all is stamped again as it replays)
    const older = JSON.parse(serializeLog(s.log.records)) as { records?: { extents?: unknown }[] } | { extents?: unknown }[];
    const records = Array.isArray(older) ? older : older.records!;
    for (const r of records) r.extents = {};
    const fd = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const f = fd.createSession();
    expect((await f.replay(JSON.stringify(older))).ok).toBe(true);
    expect(f.log.records.every((r) => r.extents === undefined)).toBe(true);
    for (const r of f.log.records) {
      f.seek(r.id);
      expect(travelledKeys(f), `at ${r.id}`).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
    }
    // a row arrives; a door at the head extends the fold over a lineage that names no extent, and the head holds the row
    land('sales', [...FIRST, ...MORE, { id: 'g', units: 33, k: 'k1' }]);
    await fd.refresh(['sales']);
    await f.overview();
    expect(travelledKeys(f), 'the head, after the door').toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5', 'k1'] }]);
    const plain = { ...(d as unknown as Record<string, unknown>), relations: [] } as unknown as DashboardDef;
    const g = (await buildDashboardAsync(plain, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await g.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(g.clausesFor('R~L')).toEqual([{ from: 'A', response: 'filter', clause: { kind: 'interval', field: 'units', value: [20, 40] } }]);
  });

  /** What `R~L` holds at the cursor: each travelled clause's values beside the rows it was folded from. */
  const served = (s: InteractionSession): unknown => s.clausesFor('R~L').map((c) => [c.clause.kind === 'match' ? c.clause.values : 'value' in c.clause ? c.clause.value : c.clause.kind, c.via?.rows]);

  it('E7 ONE SCAN PER REPLY: a door at the head counts at every stamp of its own lineage, so a seek back reads exactly; a commit on another branch, between two kept counts, serves the earlier one\'s values with its count (the window), never a mix', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const link = (response: string): Promise<string> => act(s, { verb: 'link', source: 'R~L', kind: 'point', target: 'A', response, cause } as DispatchAction);
    const g: Row = { id: 'g', units: 35, k: 'k1' };
    const s1 = await act(s, brush([20, 40])); // stamped 4: b, d
    land('sales', [...FIRST, MORE[0]!]);
    await dash.refresh(['sales']);
    const s2 = await link('highlight'); // stamped 5, branch 1: e (k4) arrived
    s.seek(s1);
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    const s3 = await link('mirror'); // stamped 6, branch 2: f (k5) arrived
    land('sales', [...FIRST, ...MORE, g]);
    await dash.refresh(['sales']);
    await link('none'); // stamped 7, the head: g (k1) arrived — the lineage s1 → s3 → head
    await s.overview(); // a door at the head
    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);

    s.seek(s3);
    f.seek(s3);
    expect(served(s), 'on the door\'s own lineage, stamped 6, synchronously').toEqual([[['k2', 'k3', 'k4', 'k5'], 4]]);
    expect(served(f)).toEqual(served(s));

    s.seek(s2);
    f.seek(s2);
    expect(served(s), 'another branch, stamped 5, no door there: the position stamped 4, values and count').toEqual([[['k2', 'k3'], 2]]);
    expect(served(f), 'the replay counted every position the brush is in force at').toEqual([[['k2', 'k3', 'k4'], 3]]);
    await s.overview();
    expect(served(s), 'after a door there').toEqual([[['k2', 'k3', 'k4'], 3]]);
    // one more row, a door at the head: the fold is scanned again, and keeps the count that door at s2 made
    land('sales', [...FIRST, ...MORE, g, { id: 'h', units: 28, k: 'k2' }]);
    await dash.refresh(['sales']);
    s.seek(s.head!);
    await s.overview();
    s.seek(s2);
    expect(served(s), 'back at s2, synchronously, after a door elsewhere').toEqual([[['k2', 'k3', 'k4'], 3]]);
  });

  it('E9 a landing a later one replaced is folded exactly to its last in-force stamp, in the walk as in the replay (white-box)', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const first = await act(s, brush([20, 40])); // stamped 4
    land('sales', [...FIRST, MORE[0]!]);
    await dash.refresh(['sales']);
    await act(s, { verb: 'link', source: 'R~L', kind: 'point', target: 'A', response: 'highlight', cause } as DispatchAction); // stamped 5: the first still in force
    await s.overview(); // a door there: the walk reads the first at 5
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    const second = await act(s, brush([21, 40])); // stamped 6: replaces the first
    await s.overview();
    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    type Held = { travelledByCommit: Map<string, { near: Map<string, { grown?: { scanned: number; counts: readonly (readonly [number, number])[] } }> }> };
    const grown = (x: InteractionSession, id: string) => [...(x as unknown as Held).travelledByCommit.get(id)!.near.values()].map((n) => n.grown);
    for (const x of [s, f]) {
      expect(grown(x, first), x === s ? 'the walk' : 'the replay').toEqual([{ scanned: 5, firsts: [1, 3, 4], counts: [[4, 2], [5, 3]] }]);
      expect(grown(x, second)).toEqual([{ scanned: 6, firsts: [1, 3, 4, 5], counts: [[6, 4]] }]);
    }
  });

  it('E8 a refresh changes what the clause selects (a formula dropped, defined again): every count is rebuilt with the values, live; the replay\'s answer is pinned, not fixed', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const formula = (expression: string): Promise<string> => act(s, { verb: 'analyze', analysisId: 'p', table: 'sales', def: { builtin: 'formula', expression, name: 'pop', table: 'sales' }, cause } as DispatchAction);
    await formula('units * 1');
    const b = await act(s, { verb: 'filter', viewId: 'A', field: 'pop', range: [20, 40], cause } as DispatchAction); // stamped 4: b, d
    expect(served(s)).toEqual([[['k2', 'k3'], 2]]);
    land('sales', [...FIRST, MORE[0]!]);
    await dash.refresh(['sales']); // the formula's column goes with the old rows
    const again = await formula('units * 0'); // stamped 5: pop is 0 on every row, so the brush selects none
    await s.overview(); // a door at the head scans again
    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const at of [b, again]) {
      s.seek(at);
      f.seek(at);
      expect(served(s), `live at ${at}, synchronously: values and count from one scan`).toEqual([[[], 0]]);
      await Promise.all([s.overview(), f.overview()]);
      expect(served(s), `live at ${at}, after a door`).toEqual([[[], 0]]);
      // KNOWN, NOT FIXED HERE: the replay folds the brush at its own commit's columns (formula 1, which the replay cannot
      // read over the grown rows) and serves it untravelled; the walk's door folded it at the head's (formula 2)
      expect(served(f), `replayed at ${at}`).toEqual([[[20, 40], undefined]]);
    }
  });

  it.each([
    ['a clear remembers the brush for a `leave` edge: its fold reaches the clear-all\'s stamp', undefined, { scanned: 6, firsts: [1, 3, 4, 5], counts: [[4, 2], [5, 3], [6, 4]] }],
    ['a clear that makes room (`replacedBy`) remembers nothing: the fold stops at the last stamp the brush was live at', 'room', { scanned: 5, firsts: [1, 3, 4], counts: [[4, 2], [5, 3]] }],
  ])('E10 one clear of several selections on a growing table: %s — the replay as the walk (white-box)', async (_, replacedBy, expected) => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const left = { ...d, links: [{ source: 'A', kind: 'interval', target: 'R~L', response: 'filter', onClear: 'leave' }] } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(left, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const first = await act(s, brush([20, 40])); // stamped 4
    land('sales', [...FIRST, MORE[0]!]);
    await dash.refresh(['sales']);
    await act(s, { verb: 'select', viewId: 'R~L', field: 'zone', value: 'Z1', cause }); // stamped 5: the brush still in force
    await s.overview();
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    const all = await act(s, clearAllAction(replacedBy === undefined ? cause : { ...cause, replacedBy })); // stamped 6: ONE commit clears both
    await s.overview();
    expect(s.log.records.find((r) => r.id === all)).toMatchObject({ viewId: 'selections:clear', clears: [{ viewId: 'A' }, { viewId: 'R~L' }], extents: { sales: 6 } });
    expect(s.log.records.find((r) => r.id === all)!.cause.replacedBy).toBe(replacedBy);
    const f = (await buildDashboardAsync(left, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    type Held = { travelledByCommit: Map<string, { near: Map<string, { grown?: unknown }> }> };
    const grown = (x: InteractionSession, id: string) => [...(x as unknown as Held).travelledByCommit.get(id)!.near.values()].map((n) => n.grown);
    expect(grown(f, first), 'the replay').toEqual([expected]);
    expect(grown(s, first), 'the walk').toEqual([expected]);
  });
});

// ── N, F: the near columns, and the columns at the commit ───────────────────

function threeTables(relations: readonly Row[]): DashboardDef {
  return {
    meta: { title: 'near columns' },
    data: {
      sales: { rows: [{ id: 'a', units: 12, k: 'k1', z: 'Z1' }, { id: 'b', units: 30, k: 'k2', z: 'Z2' }, { id: 'c', units: 22, k: 'k3', z: 'Z3' }], key: 'id' },
      regions: { rows: [{ k: 'k1', name: 'r1' }, { k: 'k2', name: 'r2' }, { k: 'k3', name: 'r3' }], key: 'k' },
      zones: { rows: [{ zone: 'Z1', label: 'one' }, { zone: 'Z2', label: 'two' }, { zone: 'Z3', label: 'three' }], key: 'zone' },
    },
    defaultTable: 'sales',
    actors: { A: { actor: 'user' }, R: { actor: 'user' }, Z: { actor: 'user' } },
    encodings: [
      { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'units' } },
      { viewId: 'R', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'L', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'name' } }] },
      { viewId: 'Z', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'Y', table: 'zones', chartKind: 'bar', channels: ['x'], initial: { x: 'label' } }] },
    ],
    links: [{ source: 'A', kind: 'interval', target: 'R~L', response: 'filter' }, { source: 'A', kind: 'interval', target: 'Z~Y', response: 'filter' }],
    linkDefault: 'none',
    relations,
  } as unknown as DashboardDef;
}
const SALES_REGIONS = { from: { table: 'sales', column: 'k' }, to: { table: 'regions', column: 'k' } };
const SALES_ZONES = { from: { table: 'sales', column: 'z' }, to: { table: 'zones', column: 'zone' } };

describe('N every near column of the source table is folded', () => {
  it('N1 a source table with two relations, on two near columns: a brush travels to both tables, live and replayed', async () => {
    const d = threeTables([SALES_REGIONS, SALES_ZONES]);
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    await act(s, brush([20, 40]));
    expect(s.clausesFor('R~L')[0]?.clause).toEqual({ kind: 'match', field: 'k', values: ['k2', 'k3'] });
    expect(s.clausesFor('Z~Y')[0]?.clause).toEqual({ kind: 'match', field: 'zone', values: ['Z2', 'Z3'] });
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(f.clausesFor('Z~Y')).toEqual(s.clausesFor('Z~Y'));
  });
});

describe('F a replay folds each landing after it re-performs the acts', () => {
  it('F1 a brush on a column a formula landed on the source travels, and a replay folds it once the formula is back', async () => {
    const d = threeTables([SALES_REGIONS]);
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    await act(s, { verb: 'analyze', analysisId: 'p', table: 'sales', def: { builtin: 'formula', expression: 'units * 1', name: 'pop', table: 'sales' }, cause } as unknown as DispatchAction);
    await act(s, { verb: 'filter', viewId: 'A', field: 'pop', range: [20, 40], cause });
    expect(s.clausesFor('R~L')[0]?.clause).toEqual({ kind: 'match', field: 'k', values: ['k2', 'k3'] });
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(f.clausesFor('R~L')).toEqual(s.clausesFor('R~L'));
  });
});

describe('P the replay folds every landing in one forward pass, each at its own commit', () => {
  it('P1 the last landing is on a branch the head is not on: a seek there after a replay serves what the walk serves (the pass reaches every landing, the last too)', async () => {
    const d = threeTables([SALES_REGIONS]);
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    const s1 = await act(s, brush([20, 40]));
    const s2 = await act(s, brush([0, 15])); // the last landing in the log
    s.seek(s1);
    await act(s, { verb: 'link', source: 'A', kind: 'interval', target: 'R~L', response: 'highlight', cause }); // the head moves to s1's other branch
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    s.seek(s2);
    f.seek(s2);
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k1'] }]);
    expect(travelledKeys(f)).toEqual(travelledKeys(s));
  });

  it('P2 one formula name defined two ways on two branches: each landing is folded over the columns at ITS commit (the pass moves the cursor to it)', async () => {
    const d = threeTables([SALES_REGIONS]);
    const pop = (expression: string): DispatchAction => ({ verb: 'analyze', analysisId: 'p', table: 'sales', def: { builtin: 'formula', expression, name: 'pop', table: 'sales' }, cause } as unknown as DispatchAction);
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    const s1 = await act(s, brush([0, 5]));
    await act(s, pop('units * 1'));
    const s3 = await act(s, { verb: 'filter', viewId: 'A', field: 'pop', range: [20, 40], cause });
    s.seek(s1);
    await act(s, pop('units * 0')); // the head's branch: the same name, every row 0
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    s.seek(s3);
    f.seek(s3);
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3'] }]);
    expect(travelledKeys(f)).toEqual(travelledKeys(s));
  });
});

describe('P5 the replay pass reuses a fold only under the same columns', () => {
  it('P5 one formula name, redefined between two landings of one clause: each landing is folded over its own definition', async () => {
    const d = threeTables([SALES_REGIONS]);
    const pop = (expression: string): DispatchAction => ({ verb: 'analyze', analysisId: 'p', table: 'sales', def: { builtin: 'formula', expression, name: 'pop', table: 'sales' }, cause } as unknown as DispatchAction);
    const onPop: DispatchAction = { verb: 'filter', viewId: 'A', field: 'pop', range: [20, 40], cause };
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    await act(s, pop('units * 1'));
    const first = await act(s, onPop);
    await act(s, pop('units * 2'));
    const second = await act(s, onPop);
    await act(s, brush([0, 15])); // replaces it, so no door at the head folds the second landing again
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const at of [first, second]) {
      s.seek(at);
      f.seek(at);
      expect(travelledKeys(f), `at ${at}`).toEqual(travelledKeys(s));
    }
    s.seek(first);
    const one = travelledKeys(s);
    s.seek(second);
    expect(travelledKeys(s), 'the two definitions select different rows').not.toEqual(one);
  });
});

describe('P6 the replay pass reuses a fold only at the same data versions', () => {
  it('P6 a refresh lands between two landings of one clause while the replay folds them: the second is folded over the new rows', async () => {
    const plain = { ...(growingDef() as unknown as Record<string, unknown>) } as { data: Record<string, { source?: Record<string, unknown> }> };
    const d = { ...plain, data: { ...plain.data, sales: { ...plain.data['sales'], source: { format: 'rows', via: 'http', at: 'https://example.test/sales' } } } } as unknown as DashboardDef;
    const walked = carrierOf({ sales: FIRST });
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [walked.carrier] });
    const s = dash.createSession();
    await act(s, brush([20, 40])); // b, d: k2, k3
    walked.land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    const second = await act(s, brush([20, 40])); // the same clause over the new rows: k2…k5
    await act(s, brush([0, 15])); // replaces it, so no door at the head folds the second landing again
    expect((s.seek(second), travelledKeys(s))).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);

    // the replay starts on the first rows; the rows move after its first engine ask, before its second
    const replayed = carrierOf({ sales: FIRST });
    const fd = await buildDashboardAsync(d, { analyses: allCalculations, sources: [replayed.carrier] });
    const f = fd.createSession();
    const runtime = (f as unknown as { runtime: { providerFor(t: string): { evaluate: (...a: unknown[]) => Promise<unknown> } | undefined } }).runtime;
    const providerFor = runtime.providerFor.bind(runtime);
    let asks = 0;
    runtime.providerFor = (table: string) => {
      const p = providerFor(table);
      if (table !== 'sales' || p === undefined) return p;
      return { ...p, evaluate: async (...a: unknown[]) => {
        const answer = await p.evaluate(...a);
        const options = a[2] as { columns?: readonly string[] } | undefined;
        if (options?.columns?.includes('k') && (asks += 1) === 1) {
          replayed.land('sales', [...FIRST, ...MORE]);
          await fd.refresh(['sales']);
        }
        return answer;
      } };
    };
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    f.seek(second);
    expect(travelledKeys(f)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
  });
});

describe('P3 the replay folds its LAST record too, before it tells any listener', () => {
  it('P3 the log ends on a landing: a host listening on the selection port reads the travel the moment the replay publishes, before the replay\'s own closing read', async () => {
    const d = threeTables([SALES_REGIONS]);
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    await act(s, brush([20, 40]));
    await act(s, brush([0, 15])); // the last record of the log, and a landing
    expect(travelledKeys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k1'] }]);
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    const heard: unknown[] = [];
    f.log.port.listen(() => heard.push(travelledKeys(f))); // a host's listener runs as the replay publishes its records
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(heard.at(-1), 'what the listener read when the last record was published').toEqual(travelledKeys(s));
  });
});

describe('M the travel is worked out once per position, under a key of everything it depends on', () => {
  it('M1 a refresh lands a `units` column on the consumer\'s table: the next synchronous read judges the clause there, not the travel kept from before', async () => {
    const regions: readonly Row[] = [{ k: 'k1', zone: 'Z1' }, { k: 'k2', zone: 'Z2' }, { k: 'k3', zone: 'Z1' }];
    const { carrier, land } = carrierOf({ regions });
    const base = threeTables([SALES_REGIONS]) as unknown as { data: Record<string, unknown> };
    const d = { ...base, data: { ...base.data, regions: { source: { format: 'rows', via: 'http', at: 'https://example.test/regions' }, key: 'k' } } } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    await act(s, brush([20, 40]));
    expect(s.clausesFor('R~L')[0]?.via?.from).toEqual({ kind: 'interval', field: 'units', value: [20, 40] }); // travelled, and now kept for this position
    land('regions', regions.map((r, i) => ({ ...r, units: 10 * (i + 1) })));
    await dash.refresh(['regions']);
    expect(s.clausesFor('R~L')).toMatchObject([{ clause: { kind: 'interval', field: 'units', value: [20, 40] } }]);
    expect(s.clausesFor('R~L')[0]?.via).toBeUndefined(); // the table has the column now: the direct path, no travel
  });
});

describe('W the window after the rows re-land, exactly as `./README.md` states it', () => {
  it('W1 a door at the tip folds again only what is live there: a seek back serves the old set until an engine-side door runs at that position', async () => {
    const sales: readonly Row[] = [{ id: 'a', units: 12, k: 'k1' }, { id: 'b', units: 30, k: 'k2' }, { id: 'c', units: 7, k: 'k1' }, { id: 'd', units: 22, k: 'k3' }];
    const { carrier, land } = carrierOf({ sales });
    const base = threeTables([SALES_REGIONS]) as unknown as { data: Record<string, unknown> };
    const d = { ...base, data: { ...base.data, sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } } } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const b1 = await act(s, brush([20, 40]));
    await act(s, brush([0, 15]));
    land('sales', sales.map((r) => (r['id'] === 'b' ? { ...r, k: 'k1' } : r)));
    await dash.refresh(['sales']);
    await s.overview(); // a door at the tip: brush 2 is live there, brush 1 is not
    s.seek(b1);
    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    f.seek(b1);
    const keys = (x: InteractionSession): unknown => x.clausesFor('R~L').map((c) => c.clause);
    expect(keys(s)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3'] }]); // the window: folded over the rows before the refresh
    expect(keys(f)).toEqual([{ kind: 'match', field: 'k', values: ['k1', 'k3'] }]); // the replay folded every landing over the rows it was replayed onto
    expect(await layerRows(s)).toEqual(['k1', 'k3']); // an engine-side door at this position folds brush 1 again, and answers over the new set
    expect(keys(s)).toEqual(keys(f)); // the window is over
  });
});

describe('P4 the replay pass reuses a fold only for the same question', () => {
  it('P4 one brush landed twice on a growing table, at two stamps, then replaced: each landing is folded to its own extent, and every position reads what the walk read', async () => {
    const { carrier, land } = carrierOf({ sales: FIRST });
    const d = growingDef();
    const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    const first = await act(s, brush([20, 40])); // stamped 4: b, d
    land('sales', [...FIRST, ...MORE]);
    await dash.refresh(['sales']);
    const second = await act(s, brush([20, 40])); // the same clause, stamped 6: b, d, e, f
    await act(s, brush([0, 15])); // another brush replaces it, so no door at the head folds the second one again
    const f = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    f.seek(second);
    expect(travelledKeys(f), 'the second landing').toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3', 'k4', 'k5'] }]);
    for (const rec of s.log.records) {
      s.seek(rec.id);
      f.seek(rec.id);
      expect(travelledKeys(f), `at ${rec.id}`).toEqual(travelledKeys(s));
    }
    f.seek(first);
    expect(travelledKeys(f)).toEqual([{ kind: 'match', field: 'k', values: ['k2', 'k3'] }]);
  });
});
