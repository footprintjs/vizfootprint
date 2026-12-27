/**
 * A CLAUSE TRAVELS A RELATION, AND THE RECORD SAYS WHERE — the same at a
 * position whoever got there: the walk that landed it, a seek back to it, or a
 * replay of the exported log (`./README.md`, "A clause travels a relation";
 * Law 3, folding as you walk equals folding a replay).
 *
 * THE LAW: what a selection travels at a position is derived there — from its
 * clause, the link graph and the columns at the cursor — and the only thing
 * kept is what the source's engine said about the clause's rows (one fold per
 * landing commit and near column, stamped with the data versions, read at a
 * position over the rows that position names), so the answer is a function of
 * the record up to that position and of the rows.
 *
 * The case table (also in the pull request text). "3.1.0" is main `fa7bd8e`;
 * each row is read at its last commit unless it names one; rows are counted by
 * `viewQuery` on the layer `R~L` (and `Q~M`) over `regions`; a brush is
 * `units [20, 40]`, rows b (k2) and d (k3).
 *
 * | case | 3.1.0 live | 3.1.0 replayed | after (both) |
 * |---|---|---|---|
 * | 1 brush, then link A→R~L `filter` | R~L narrowed, 3 rows | R~L travelled, 2 rows | travelled, 2 rows |
 * | 2 link A→R~L, brush, then link A→Q~M (same table, same relation) | R~L travelled 2; Q~M narrowed 3 | both travelled, 2 rows | both travelled, 2 rows |
 * | 3 link A→R~L, brush, link A→R~L `none`; read at the brush | travelled, 2 rows | narrowed, 3 rows | travelled, 2 rows |
 * | 4 link A→R~L, brush, then the edge maps `units → zone` | direct, 0 rows | direct, 0 rows | direct, 0 rows (an aim stands; no travel) |
 * | 5 link A→R~L, brush, then a formula lands `units` on `regions` | travelled, 2 rows | direct, 0 rows | direct, 0 rows (the table has the column now) |
 * | 5b the same; read at the brush | travelled, 2 rows | narrowed, 3 rows | travelled, 2 rows |
 * | 6 link A→R~L `leave`, brush, clear, then link A→Q~M `leave` | R~L travelled 2; Q~M narrowed 3 | both travelled, 2 rows | both travelled, 2 rows |
 * | 7 a walk on the edges, then the link edges→nodes added | nodes narrowed | nodes travelled | nodes travelled (by identity, no engine ask) |
 * | 8 the source's rows re-land (refresh) after the link | the window: a synchronous read serves the old set until the next engine-side door | — | the same window; the next engine-side door folds again the selections live where it runs (a seek back to another serves its old set until a door runs there) |
 * | 9 no relation declared: brush, then link A→R~L | narrowed, 3 rows | narrowed, 3 rows | narrowed, 3 rows; every reply and log byte-identical to 3.1.0 (a comparison run, in the pull request text) |
 * | 9b a pick on a table no relation touches, beside a relation; a second pick; cleared; replayed and sought back to the first | — | — | nothing asked, nothing travels, the same answer on both |
 * | 10 generated sessions: every kind of selection, `link` add / change / remove across and within a table, formulas, refreshes, seeks, undos, path switches; one in three over a `growing` table that gains rows between commits | differ at some positions | — | equal at every position: every `clausesFor`, `viewQuery`, `viz.why`, the overview and `reaches` |
 *
 * The commit kinds that can change a travel: a selection (it lands or drops
 * the clause), a `link` (edges, responses, mappings), and an `analyze` that
 * lands a column or a table (the columns at the cursor). None of them refolds
 * anything: the travel is read at the cursor. A refresh is not a commit; it
 * moves the rows, and the version stamp folds again (case 8). What a travel
 * is folded over is pinned input by input in `./travelFold.session.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, layerAddress } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import { serializeLog } from '../log/index.js';
import { mulberry32 } from '../fdr/rng.js';
import { NETWORK_RELATIONS, edgesLayer, makeNetworkDef, nodesLayer } from '../def/network.fixture.js';
import { vizAsTools } from '../agent/vizAsTools.js';
import type { DispatchAction, InteractionSession } from './index.js';
import type { PredicateClause } from '../data/index.js';
import { allCalculations } from '../calculations/index.js';

const cause = (who: 'user' | 'agent' = 'user'): Cause => ({ requestedBy: who, computedBy: who, intent: 'a test' });

type Row = Record<string, unknown>;
const SALES: readonly Row[] = [
  { id: 'a', region: 'North', units: 12, price: 4, k: 'k1' },
  { id: 'b', region: 'North', units: 30, price: 6, k: 'k2' },
  { id: 'c', region: 'South', units: 7, price: 4, k: 'k1' },
  { id: 'd', region: 'East', units: 22, price: 6, k: 'k3' },
];
const REGIONS: readonly Row[] = [
  { k: 'k1', zone: 'Z1', pop: 5 },
  { k: 'k2', zone: 'Z2', pop: 7 },
  { k: 'k3', zone: 'Z1', pop: 9 },
];
const RELATION = { from: { table: 'sales', column: 'k' }, to: { table: 'regions', column: 'k' } };
const LAYERS = ['R~L', 'Q~M'] as const;

/** A scatter A over `sales`, and two layers over `regions` (R~L, Q~M). Untyped inline rows, as a host writes them. */
function salesDef(opts: { relation?: boolean; links?: readonly Row[]; linkDefault?: 'none' | 'crossfilter' } = {}): DashboardDef {
  return {
    meta: { title: 'relation travel' },
    data: { sales: { rows: [...SALES], key: 'id' }, regions: { rows: [...REGIONS], key: 'k' } },
    defaultTable: 'sales',
    actors: { A: { actor: 'user' }, R: { actor: 'user' }, Q: { actor: 'user' } },
    encodings: [
      { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
      { viewId: 'R', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'L', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' } }] },
      { viewId: 'Q', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'M', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' } }] },
    ],
    links: [...(opts.links ?? [])],
    linkDefault: opts.linkDefault ?? 'none',
    ...(opts.relation === false ? {} : { relations: [RELATION] }),
  } as unknown as DashboardDef;
}

const brush = (range: [number, number] | null = [20, 40]): DispatchAction => ({ verb: 'filter', viewId: 'A', field: 'units', range, cause: cause() });
const link = (target: string, response: string | null, extra: Row = {}): DispatchAction => ({ verb: 'link', source: 'A', kind: 'interval', target, response, cause: cause(), ...extra }) as unknown as DispatchAction;
const unitsOnRegions: DispatchAction = { verb: 'analyze', analysisId: 'u', table: 'regions', def: { builtin: 'formula', expression: 'pop * 1', name: 'units', table: 'regions' }, cause: cause() } as unknown as DispatchAction;

async function land(s: InteractionSession, acts: readonly DispatchAction[]): Promise<string[]> {
  const ids: string[] = [];
  for (const a of acts) {
    const r = await s.dispatch(a);
    expect(r.ok, JSON.stringify(r)).toBe(true);
    ids.push(s.cursor()!);
  }
  return ids;
}

/** What a layer shows and how the overview says the selection reached it — the two facts the fault split. */
async function layerReads(s: InteractionSession): Promise<Record<string, string>> {
  const o = await s.overview();
  const out: Record<string, string> = {};
  for (const v of LAYERS) {
    const q = await s.viewQuery({ viewId: v });
    const how = [...o.activeSelections, ...o.clearedSelections].flatMap((r) => r.reaches ?? []).find((e) => e.view === v)?.how ?? '-';
    out[v] = `${how}, ${q.ok ? q.count : 'refused'} rows`;
  }
  return out;
}

/** The walk's answer read straight after the acts (synchronously first), and the replay's after an import and a seek. */
async function liveAndReplayed(d: DashboardDef, acts: readonly DispatchAction[], at = -1): Promise<{ live: Record<string, string>; replayed: Record<string, string>; liveClauses: unknown; replayedClauses: unknown }> {
  const s = buildDashboard(d, { analyses: allCalculations }).createSession();
  const ids = await land(s, acts);
  const k = ids.at(at)!;
  s.seek(k);
  const liveClauses = LAYERS.map((v) => s.clausesFor(v));
  const live = await layerReads(s);
  const f = buildDashboard(d, { analyses: allCalculations }).createSession();
  expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
  f.seek(k);
  const replayedClauses = LAYERS.map((v) => f.clausesFor(v));
  return { live, replayed: await layerReads(f), liveClauses, replayedClauses };
}

describe('the case table: each sequence answers the same live and after export, import and seek', () => {
  it.each([
    ['1 brush, then link A→R~L', [brush(), link('R~L', 'filter')], -1, { 'R~L': 'travelled, 2 rows', 'Q~M': '-, 3 rows' }],
    ['2 link A→R~L, brush, then link A→Q~M', [link('R~L', 'filter'), brush(), link('Q~M', 'filter')], -1, { 'R~L': 'travelled, 2 rows', 'Q~M': 'travelled, 2 rows' }],
    ['3 link A→R~L, brush, link A→R~L none; read at the brush', [link('R~L', 'filter'), brush(), link('R~L', 'none')], 1, { 'R~L': 'travelled, 2 rows', 'Q~M': '-, 3 rows' }],
    ['3b the same, read at the tip', [link('R~L', 'filter'), brush(), link('R~L', 'none')], -1, { 'R~L': '-, 3 rows', 'Q~M': '-, 3 rows' }],
    // a `highlight` travels too; it marks rows and drops none, so the layer's window keeps its three
    ['3c the edge un-declared (`response: null`), then declared again as `highlight`', [link('R~L', 'filter'), brush(), link('R~L', null), link('R~L', 'highlight')], -1, { 'R~L': 'travelled, 3 rows', 'Q~M': '-, 3 rows' }],
    ['4 the edge maps units→zone after the brush', [link('R~L', 'filter'), brush(), link('R~L', 'filter', { mapping: [{ from: 'units', to: 'zone' }] })], -1, { 'R~L': 'direct, 0 rows', 'Q~M': '-, 3 rows' }],
    ['5 a formula lands `units` on regions after the brush', [link('R~L', 'filter'), brush(), unitsOnRegions], -1, { 'R~L': 'direct, 0 rows', 'Q~M': '-, 3 rows' }],
    ['5b the same, read at the brush', [link('R~L', 'filter'), brush(), unitsOnRegions], 1, { 'R~L': 'travelled, 2 rows', 'Q~M': '-, 3 rows' }],
    ['6 a cleared source both edges `leave`', [link('R~L', 'filter', { onClear: 'leave' }), brush(), brush(null), link('Q~M', 'filter', { onClear: 'leave' })], -1, { 'R~L': 'travelled, 2 rows', 'Q~M': 'travelled, 2 rows' }],
  ] as const)('%s', async (_name, acts, at, expected) => {
    const { live, replayed, liveClauses, replayedClauses } = await liveAndReplayed(salesDef(), acts as readonly DispatchAction[], at);
    expect(live).toEqual(expected);
    expect(replayed).toEqual(live);
    expect(replayedClauses).toEqual(liveClauses);
  });

  it('9 no relation: nothing travels, live or replayed, and the clause is narrowed', async () => {
    const { live, replayed } = await liveAndReplayed(salesDef({ relation: false }), [brush(), link('R~L', 'filter')]);
    expect(live).toEqual({ 'R~L': 'narrowed, 3 rows', 'Q~M': '-, 3 rows' });
    expect(replayed).toEqual(live);
  });
});

describe('9b a table no relation touches, on a dashboard with a relation', () => {
  it('a pick there, a second pick, cleared, then replayed and sought back to the first: it asks nothing, travels nothing, and answers as the walk did', async () => {
    const base = salesDef({ linkDefault: 'crossfilter' }) as unknown as { data: Record<string, unknown>; actors: Record<string, unknown>; encodings: unknown[] };
    const d = {
      ...base,
      data: { ...base.data, notes: { rows: [{ id: 'n1', tag: 'x' }, { id: 'n2', tag: 'y' }], key: 'id' } },
      actors: { ...base.actors, N: { actor: 'user' } },
      encodings: [...base.encodings, { viewId: 'N', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'L', table: 'notes', chartKind: 'bar', channels: ['x'], initial: { x: 'tag' } }] }],
    } as unknown as DashboardDef;
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    const [pick] = await land(s, [
      { verb: 'select', viewId: 'N~L', field: 'tag', value: 'x', cause: cause() },
      { verb: 'select', viewId: 'N~L', field: 'tag', value: 'y', cause: cause() },
      { verb: 'select', viewId: 'N~L', field: 'tag', value: null, cause: cause() },
    ]);
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    // the first pick is neither live nor remembered at the tip, and its table has no near column, so no door folds for it: the sought commit holds no record — and needs none
    expect(f.seek(pick!).ok && s.seek(pick!).ok).toBe(true);
    expect(f.clausesFor('N~L')).toEqual(s.clausesFor('N~L'));
    expect(f.clausesFor('A')).toEqual(s.clausesFor('A'));
    expect((await f.overview()).activeSelections).toEqual((await s.overview()).activeSelections);
  });
});

describe('7 a walk travels by identity, whenever its edge is declared', () => {
  const EDGES = layerAddress('net', 'edges');
  const NODES = layerAddress('net', 'nodes');
  const WALKABLE = [{ viewId: 'net', canProbe: true, encodings: ['point', 'neighbourhood'] as const }];
  it('a walk, then the link edges→nodes added: travelled on the walk and after replay, with the walked ids', async () => {
    const d = makeNetworkDef([nodesLayer, edgesLayer], { relations: NETWORK_RELATIONS, capabilities: WALKABLE, links: [], linkDefault: 'none' } as Partial<DashboardDef>);
    const s = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await s.dispatch({ verb: 'select', viewId: EDGES, field: 'source', seed: 'cold', cause: cause() })).ok).toBe(true);
    expect((await s.dispatch({ verb: 'link', source: EDGES, kind: 'neighbourhood', target: NODES, response: 'filter', cause: cause() })).ok).toBe(true);
    expect(s.clausesFor(NODES)[0]?.clause).toEqual({ kind: 'match', field: 'id', values: ['cold', 'flu', 'strep'] });
    const f = buildDashboard(d, { analyses: allCalculations }).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(f.clausesFor(NODES)).toEqual(s.clausesFor(NODES));
    expect((await f.overview()).activeSelections).toEqual((await s.overview()).activeSelections);
  });
});

describe('8 the rows move: a refresh folds again at the next engine-side door, on both paths', () => {
  it('link, brush, then the source re-lands: the window, then the new set — and a replay into a fresh dashboard reads the new set', async () => {
    let current = { rows: SALES.map((r) => ({ ...r })), version: 'v1' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
    };
    const base = salesDef();
    const sourced = { ...base, data: { ...base.data, sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } } } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(sourced, { analyses: allCalculations, sources: [carrier] });
    const s = dash.createSession();
    await land(s, [link('R~L', 'filter'), brush()]);
    expect(s.clausesFor('R~L')[0]?.clause).toEqual({ kind: 'match', field: 'k', values: ['k2', 'k3'] });
    current = { rows: SALES.map((r) => (r['id'] === 'b' ? { ...r, k: 'k1' } : { ...r })), version: 'v2' };
    expect((await dash.refresh(['sales'])).tables['sales']).toMatchObject({ changed: true });
    expect(s.clausesFor('R~L')[0]?.clause).toEqual({ kind: 'match', field: 'k', values: ['k2', 'k3'] }); // the window, as stated
    expect((await s.overview()).activeSelections[0]?.travelled?.['R~L']?.clause).toEqual({ kind: 'match', field: 'k', values: ['k1', 'k3'] });
    const f = (await buildDashboardAsync(sourced, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await f.replay(serializeLog(s.log.records))).ok).toBe(true);
    expect(f.clausesFor('R~L')).toEqual(s.clausesFor('R~L'));
  });
});

// ── the property: generated sessions, compared at every position ─────────────

const SALES_ADDRESSES = ['A', 'B', 'H'] as const;
const REGION_ADDRESSES = ['R~L', 'Q~M', 'T~Z'] as const;
const ADDRESSES = [...SALES_ADDRESSES, ...REGION_ADDRESSES] as const;
const CONSUMERS = ['A', 'B', 'H', 'R', 'R~L', 'Q', 'Q~M', 'T', 'T~Z'] as const;
const RESPONSES = ['filter', 'highlight', 'navigate', 'mirror', 'none', null] as const;
const ON_CLEAR = [undefined, 'leave', 'showAll', 'excludeAll'] as const;

interface Gen {
  int: (lo: number, hi: number) => number;
  pick: <T>(xs: readonly T[]) => T;
  chance: (p: number) => boolean;
}
function gen(seed: number): Gen {
  const next = mulberry32(seed);
  const int = (lo: number, hi: number): number => lo + Math.floor(next() * (hi - lo + 1));
  return { int, pick: (xs) => xs[int(0, xs.length - 1)]!, chance: (p) => next() < p };
}

/** Six charts, three over each table: A scatter, B bar, H heat map over `sales`; layers R~L, Q~M and T~Z over `regions`. A `growing` `sales` source only ever appends rows, and each commit is stamped with how many had arrived. */
function generatedDef(g: Gen, relation: boolean, growing: boolean): DashboardDef {
  const links: Row[] = [];
  for (let i = g.int(0, 4); i > 0; i--) {
    const source = g.pick(ADDRESSES);
    const target = g.pick(ADDRESSES.filter((a) => a !== source));
    const kind = g.pick(['point', 'interval', 'match', 'cell'] as const);
    if (links.some((l) => l['source'] === source && l['target'] === target && l['kind'] === kind)) continue;
    const response = g.pick(RESPONSES.filter((r) => r !== null));
    links.push({ source, kind, target, response });
  }
  return {
    meta: { title: 'generated' },
    data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales', ...(growing ? { arrival: 'growing' } : {}) }, key: 'id' }, regions: { rows: [...REGIONS], key: 'k' } },
    defaultTable: 'sales',
    actors: { A: { actor: 'user' }, B: { actor: 'user', label: 'Regions bar' }, H: { actor: 'user' }, R: { actor: 'user' }, Q: { actor: 'user' }, T: { actor: 'user' } },
    encodings: [
      { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
      { viewId: 'B', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
      { viewId: 'H', chartKind: 'heatmap', channels: ['x', 'y'], initial: { x: 'price', y: 'region' } },
      { viewId: 'R', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'L', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' } }] },
      { viewId: 'Q', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'M', table: 'regions', chartKind: 'bar', channels: ['x'], initial: { x: 'zone' }, label: 'Zones' }] },
      { viewId: 'T', chartKind: 'bar', channels: ['x'], layers: [{ layerId: 'Z', table: 'regions', chartKind: 'point', channels: ['x'], initial: { x: 'zone' } }] },
    ],
    links,
    linkDefault: g.chance(0.5) ? 'crossfilter' : 'none',
    ...(relation ? { relations: [RELATION] } : {}),
  } as unknown as DashboardDef;
}

/** One generated act on the session's own doors, or a cursor move; `undefined` when the roll has nothing to act on. */
type Step = { readonly act: DispatchAction } | { readonly move: 'seek' | 'undo' | 'newPath' | 'switchPath' | 'refresh' };
function stepOf(g: Gen): Step {
  const roll = g.int(0, 19);
  const who = g.chance(0.3) ? 'agent' : 'user';
  if (roll <= 8) {
    const clear = g.chance(0.2);
    const viewId = g.pick(roll <= 6 ? SALES_ADDRESSES : REGION_ADDRESSES);
    if (viewId === 'R~L' || viewId === 'Q~M' || viewId === 'T~Z') return { act: { verb: 'select', viewId, field: 'zone', value: clear ? null : g.pick(['Z1', 'Z2']), cause: cause(who) } };
    switch (g.int(0, 3)) {
      case 0: return { act: { verb: 'select', viewId, field: 'region', value: clear ? null : g.pick(['North', 'South', 'East']), cause: cause(who) } };
      case 1: return { act: { verb: 'select', viewId, field: 'region', values: clear ? null : g.pick([['North', 'East'], ['South']]), ...(g.chance(0.2) ? { exclude: true } : {}), cause: cause(who) } as DispatchAction };
      case 2: return { act: { verb: 'filter', viewId, field: 'units', range: clear ? null : [g.int(0, 15), g.int(16, 40)], cause: cause(who) } };
      default: return { act: { verb: 'select', viewId, fields: ['region', 'price'], values: clear ? null : [g.pick(['North', 'South']), [3, g.int(4, 7)]], cause: cause(who) } as unknown as DispatchAction };
    }
  }
  if (roll <= 13) {
    const source = g.pick(ADDRESSES);
    const target = g.pick(ADDRESSES.filter((a) => a !== source));
    const onClear = g.pick(ON_CLEAR);
    const mapping = g.chance(0.12) ? { mapping: [{ from: 'region', to: 'zone' }] } : {};
    return { act: { verb: 'link', source, kind: g.pick(['point', 'interval', 'match', 'cell'] as const), target, response: g.pick(RESPONSES), ...(onClear ? { onClear } : {}), ...mapping, cause: cause(who) } as unknown as DispatchAction };
  }
  if (roll === 14) return { act: unitsOnRegions };
  return { move: g.pick(['seek', 'seek', 'undo', 'newPath', 'switchPath', 'refresh'] as const) };
}

/**
 * Everything a reader can be served at the cursor, as one string: the synchronous reads FIRST (every `clausesFor`;
 * `viz.why` on every chart and every selection), then the engine-side ones (the overview, every `viewQuery`, the
 * agent's `viz.whats_here`), so a synchronous read never borrows a fold an engine-side door made a moment before.
 */
async function servedAt(s: InteractionSession, port: ReturnType<typeof vizAsTools>): Promise<string> {
  const clauses = CONSUMERS.map((c) => s.clausesFor(c));
  const whyChart = await Promise.all(CONSUMERS.map((c) => port.call('viz.why', { target: { kind: 'chart', viewId: c } })));
  const whySelection = await Promise.all(ADDRESSES.map((c) => port.call('viz.why', { target: { kind: 'selection', viewId: c } })));
  const o = await s.overview();
  const overview = { activeSelections: o.activeSelections, clearedSelections: o.clearedSelections, filters: o.filters, selectedRowCount: o.selectedRowCount, links: o.links, views: o.views };
  const queries = [];
  for (const c of CONSUMERS) {
    const q = await s.viewQuery({ viewId: c });
    queries.push(q.ok ? { count: q.count, rows: q.rows, clauses: q.clauses } : q);
  }
  const here = (await port.call('viz.whats_here', {})) as { activeSelections?: unknown; clearedSelections?: unknown };
  return JSON.stringify({ clauses, whyChart, whySelection, overview, queries, here: [here.activeSelections, here.clearedSelections] });
}

/**
 * THE PLAIN ORACLE, written apart from the session code: a clause over one row, for the kinds the generator makes
 * (its rows hold no null, and every list is non-empty). `undefined` when the clause names a column the row lacks.
 */
function keeps(row: Row, c: PredicateClause): boolean | undefined {
  const inRange = (v: unknown, [lo, hi]: readonly unknown[]): boolean => typeof v === typeof (lo ?? hi) && (lo === null || (v as number) >= (lo as number)) && (hi === null || (v as number) <= (hi as number));
  const named = c.kind === 'cell' ? c.fields : 'field' in c ? [c.field] : [];
  if (named.length === 0 || named.some((f) => !(f in row))) return undefined;
  switch (c.kind) {
    case 'point': return row[c.field] === c.value;
    case 'interval': return c.value === null || inRange(row[c.field], c.value);
    case 'match': return c.values.includes(row[c.field]) !== (c.exclude === true);
    case 'cell': return c.value === null || c.fields.every((f, i) => { const side = c.value![i]; return Array.isArray(side) ? inRange(row[f], side) : row[f] === side; });
    default: throw new Error(`the oracle has no arm for ${c.kind}`);
  }
}
const distinctSorted = (xs: readonly unknown[]): string[] => [...new Set(xs.filter((x) => x !== null && x !== undefined).map(String))].sort();

/**
 * At one position, every chart's carried clauses and rows against the oracle: the source's rows AT THIS POSITION
 * (`rows`: a growing table cut to the commit's extent behind the head, every row at it) filtered by the clause the
 * source made (`via.from`) give the travelled values and `via.rows`; and a chart's rows are its table's rows kept by
 * every `filter` clause that reached it (skipped when one names a column the table's rows lack — a landed formula).
 */
async function againstOracle(s: InteractionSession, rows: { readonly sales: readonly Row[]; readonly regions: readonly Row[] }, at: string, tally: Tally): Promise<void> {
  for (const c of CONSUMERS) {
    for (const reach of s.clausesFor(c)) {
      if (reach.via === undefined) continue;
      const source = (SALES_ADDRESSES as readonly string[]).includes(reach.from) ? rows.sales : rows.regions;
      const under = source.filter((r) => keeps(r, reach.via!.from) === true);
      expect(reach.clause.kind === 'match' ? distinctSorted(reach.clause.values) : reach.clause, `${at}: what ${reach.from} carried to ${c}`).toEqual(distinctSorted(under.map((r) => r['k'])));
      expect(reach.via.rows, `${at}: the rows under ${reach.from}'s clause`).toBe(under.length);
      tally.oracleTravels++;
    }
    const q = await s.viewQuery({ viewId: c });
    if (!q.ok) continue;
    const own = q.key === 'id' ? rows.sales : rows.regions;
    const filters = q.clauses.filter((r) => r.response === 'filter').map((r) => r.clause);
    if (own.length > 0 && filters.some((f) => keeps(own[0]!, f) === undefined)) continue;
    const kept = own.filter((r) => filters.every((f) => keeps(r, f)));
    expect(q.count, `${at}: the rows of ${c}`).toBe(kept.length);
    if (q.rows.length === q.count) expect(distinctSorted(q.rows.map((r) => r[q.key!]))).toEqual(distinctSorted(kept.map((r) => r[q.key!])));
    tally.oracleWindows++;
  }
}

/**
 * ONE SCAN PER REPLY, read synchronously (before any engine-side door, so inside the window too): a travelled clause's
 * row count names a prefix of the source rows under the clause — the rows of one scan — and its values must be exactly
 * that prefix's near values. A reply mixing two scans (values cut at one extent, the count kept at another) fails here.
 * Sound only while every earlier scan is a prefix of `rows`: a growing table, or one no refresh rewrote.
 */
function servedFromOneScan(s: InteractionSession, rows: { readonly sales: readonly Row[]; readonly regions: readonly Row[] }, at: string, tally: Tally): void {
  for (const c of CONSUMERS) {
    for (const reach of s.clausesFor(c)) {
      if (reach.via === undefined) continue;
      const source = (SALES_ADDRESSES as readonly string[]).includes(reach.from) ? rows.sales : rows.regions;
      const under = source.filter((r) => keeps(r, reach.via!.from) === true);
      const served = reach.clause.kind === 'match' ? distinctSorted(reach.clause.values) : reach.clause;
      expect(served, `${at}: what ${reach.from} carried to ${c} is the values of the ${reach.via.rows} rows it counts`).toEqual(distinctSorted(under.slice(0, reach.via.rows).map((r) => r['k'])));
      tally.oneScanReplies++;
    }
  }
}

interface Tally {
  sessions: number;
  positions: number;
  liveReads: number;
  travelled: number;
  selectionBeforeLink: number;
  regionSelections: number;
  refreshes: number;
  grown: number;
  formulas: number;
  seeks: number;
  undos: number;
  paths: number;
  oracleTravels: number;
  oracleWindows: number;
  oneScanReplies: number;
  branched: number;
}

async function runSession(seed: number, tally: Tally): Promise<void> {
  const g = gen(seed);
  let current = { rows: SALES.map((r) => ({ ...r })), version: 'v1' };
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
  };
  const growing = seed % 3 === 0; // read off the seed, so the generator's own draws are the same as before tables grew
  const d = generatedDef(g, true, growing);
  const dash = await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] });
  const s = dash.createSession();
  const port = vizAsTools(s);
  /** every answer the walk served, read straight after the step that left the cursor there, with the log it held then. */
  const atTheTime: { readonly k: string; readonly head: string; readonly log: string; readonly version: string; readonly served: string }[] = [];
  const landed: string[] = [];
  let refreshed = false;
  let pathN = 0;
  let selecting = false;
  for (let i = g.int(6, 14); i > 0; i--) {
    const step = stepOf(g);
    if ('act' in step) {
      const r = await s.dispatch(step.act);
      if (!r.ok) continue;
      if (step.act.verb === 'filter' || step.act.verb === 'select') selecting = true;
      if (step.act.verb === 'select' && (REGION_ADDRESSES as readonly string[]).includes(step.act.viewId)) tally.regionSelections++;
      if (step.act.verb === 'link' && selecting) tally.selectionBeforeLink++;
      if (step.act.verb === 'analyze') tally.formulas++;
      landed.push(s.cursor()!);
    } else if (step.move === 'seek' && landed.length > 1) {
      s.seek(g.pick(landed.slice(0, -1)));
      tally.seeks++;
    } else if (step.move === 'undo' && landed.length > 0) {
      const u = await s.undo(g.pick(landed));
      if (!u.ok) continue;
      tally.undos++;
      landed.push(s.cursor()!);
    } else if ((step.move === 'newPath' || step.move === 'switchPath') && growing) {
      // a growing table is read whole at the HEAD and up to the commit's stamp behind it (`extentHere`), and which commit
      // is the head is path state a log does not carry: a path move would set two heads side by side, not two paths to one
      continue;
    } else if (step.move === 'newPath' && landed.length > 1) {
      if (s.newPathAt(g.pick(landed), `p${pathN + 1}`).ok) pathN++;
      tally.paths++;
    } else if (step.move === 'switchPath' && pathN > 0) {
      s.switchPath(g.chance(0.5) ? 'main' : `p${g.int(1, pathN)}`);
    } else if (step.move === 'refresh') {
      const version = `v${Number(current.version.slice(1)) + 1}`;
      // a growing table only gains rows (between two commits, so a later commit names more of them than an earlier one); another is re-keyed
      const arrived = (n: number): Row => ({ id: `${version}-${n}`, region: g.pick(['North', 'South', 'East']), units: g.int(0, 40), price: g.int(3, 7), k: g.pick(['k1', 'k2', 'k3']) });
      current = growing ? { rows: [...current.rows, ...Array.from({ length: g.int(1, 2) }, (_, n) => arrived(n))], version } : { rows: current.rows.map((r) => ({ ...r, k: g.pick(['k1', 'k2', 'k3']) })), version };
      await dash.refresh(['sales']);
      refreshed = true;
      tally.refreshes++;
      if (growing) tally.grown++;
    } else continue;
    const k = s.cursor();
    if (k === null) continue;
    if (growing || !refreshed) servedFromOneScan(s, { sales: current.rows, regions: REGIONS }, `seed ${seed} at ${k}, at the time`, tally);
    // after a refresh a synchronous read may serve the old set until an engine-side door folds again (the window,
    // `./README.md`): the walk is read engine-side first then, as the replay will be
    if (refreshed) await s.overview();
    atTheTime.push({ k, head: s.head!, log: serializeLog(s.log.records), version: current.version, served: await servedAt(s, port) });
  }
  if (landed.length === 0) return;
  // the exported log, replayed into a fresh session of a fresh dashboard over the same rows
  const fresh = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
  expect((await fresh.replay(serializeLog(s.log.records))).ok).toBe(true);
  // the exported log holds the records, not the path the walk stood on: a replay ends on the last lineage it landed.
  // The head is the present (a count there reads every row now; behind it, only what its commit saw), so the fresh
  // session is stood on the walk's head before a position is compared
  if (fresh.head !== s.head) expect(fresh.newPathAt(s.head!, 'the-walk-head').ok).toBe(true);
  const freshPort = vizAsTools(fresh);
  tally.sessions++;
  for (const rec of s.log.records) {
    s.seek(rec.id);
    fresh.seek(rec.id);
    if (growing || !refreshed) {
      servedFromOneScan(s, { sales: current.rows, regions: REGIONS }, `seed ${seed} at ${rec.id}, live`, tally);
      servedFromOneScan(fresh, { sales: current.rows, regions: REGIONS }, `seed ${seed} at ${rec.id}, replayed`, tally);
    }
    // a refreshed session is read engine-side first on both, so neither serves a fold the rows moved from under
    if (refreshed) await Promise.all([s.overview(), fresh.overview()]);
    const live = await servedAt(s, port);
    const replayed = await servedAt(fresh, freshPort);
    expect(replayed, `seed ${seed} at ${rec.id}`).toBe(live);
    const salesHere = growing && rec.id !== s.head ? current.rows.slice(0, rec.extents!['sales']) : current.rows; // appended only, so source order is arrival order
    await againstOracle(s, { sales: salesHere, regions: REGIONS }, `seed ${seed} at ${rec.id}, live`, tally);
    await againstOracle(fresh, { sales: salesHere, regions: REGIONS }, `seed ${seed} at ${rec.id}, replayed`, tally);
    if (live.includes('"via":')) tally.travelled++;
    tally.positions++;
  }
  // and what the walk showed AT THE TIME equals a replay of the log it held then, sought to the same commit — over
  // the same rows (a capture from before the last refresh was read over rows no dashboard serves any more)
  for (const shown of atTheTime) {
    if (shown.version !== current.version) continue;
    const then = (await buildDashboardAsync(d, { analyses: allCalculations, sources: [carrier] })).createSession();
    expect((await then.replay(shown.log)).ok).toBe(true);
    if (then.head !== shown.head) expect(then.newPathAt(shown.head, 'the-walk-head').ok).toBe(true); // the head the walk stood on, as above
    then.seek(shown.k);
    if (refreshed) await then.overview();
    expect(await servedAt(then, vizAsTools(then)), `seed ${seed} at ${shown.k}, as the walk showed it`).toBe(shown.served);
    tally.liveReads++;
  }
  // ONE SCAN PER REPLY where a mix could arise (a growing session only, after every check above, so no draw moves): from a
  // commit where a `sales` selection travels, two branches, each after rows arrive — the first left with no door on it,
  // the second read by a door at its head, which extends the fold past the first's stamp without counting there. Then
  // every position, read synchronously, must serve the values and the count of one scan.
  if (!growing) return;
  const from = s.log.records.find((r) => {
    s.seek(r.id);
    return CONSUMERS.some((c) => s.clausesFor(c).some((reach) => reach.via !== undefined && (SALES_ADDRESSES as readonly string[]).includes(reach.from)));
  });
  if (from === undefined) return;
  for (const n of [0, 1]) {
    s.seek(from.id);
    current = { rows: [...current.rows, { id: `late-${n}`, region: 'North', units: 20 + n, price: 5, k: ['k1', 'k2', 'k3'][n]! }], version: `v${Number(current.version.slice(1)) + 1}` };
    await dash.refresh(['sales']);
    await s.dispatch({ verb: 'link', source: 'R~L', kind: 'point', target: 'A', response: n === 0 ? 'highlight' : 'none', cause: cause() });
  }
  await s.overview();
  for (const rec of s.log.records) {
    s.seek(rec.id);
    servedFromOneScan(s, { sales: current.rows, regions: REGIONS }, `seed ${seed} at ${rec.id}, branched`, tally);
  }
  tally.branched++;
}

describe('the property: a replay of the exported log serves what the walk served, at every position', () => {
  it('generated sessions over two tables joined by a relation, one in three over a table that grows between commits', async () => {
    const seeds = Number(process.env['TRAVEL_SEEDS'] ?? 40);
    const tally: Tally = { sessions: 0, positions: 0, liveReads: 0, travelled: 0, selectionBeforeLink: 0, regionSelections: 0, refreshes: 0, grown: 0, formulas: 0, seeks: 0, undos: 0, paths: 0, oracleTravels: 0, oracleWindows: 0, oneScanReplies: 0, branched: 0 };
    for (let seed = 1; seed <= seeds; seed++) await runSession(seed, tally);
    if (process.env['TRAVEL_SEEDS'] !== undefined) process.stderr.write(`travel tally ${JSON.stringify(tally)}\n`);
    // the generator reached every corner it names (thresholds for the default 40 seeds)
    expect(tally.sessions).toBeGreaterThanOrEqual(seeds * 0.9);
    expect(tally.travelled).toBeGreaterThan(0);
    expect(tally.selectionBeforeLink).toBeGreaterThan(0);
    expect(tally.regionSelections).toBeGreaterThan(0); // a clause on the far side travels back across the relation
    expect(tally.refreshes).toBeGreaterThan(0);
    expect(tally.grown).toBeGreaterThan(0); // a growing table gained rows between two commits
    expect(tally.formulas).toBeGreaterThan(0);
    expect(tally.seeks + tally.undos + tally.paths).toBeGreaterThan(0);
    expect(tally.liveReads).toBeGreaterThan(0);
    expect(tally.oracleTravels).toBeGreaterThan(0);
    expect(tally.oracleWindows).toBeGreaterThan(0);
    expect(tally.oneScanReplies).toBeGreaterThan(0);
    expect(tally.branched).toBeGreaterThan(0);
  }, 120_000);
});
