/**
 * HOW MANY ROWS A LINKED CHART KEEPS — `overview().views[].rowCount`, through
 * the real path: `buildDashboard` → session → `dispatch` / `seek` → `overview()`.
 *
 * "today" is main `9b3280b`: no view row carries a count, and the only number
 * is `selectedRowCount`, which ignores links. Every count below is read with
 * `overview({ rowCounts: true })` (rows 24 and 25 read without it too). Every expected number below is
 * the test's own filter over the rows (`keep`), and each served count is also
 * held to what the chart's own window counts (`viewQuery({ viewId }).count`).
 *
 * | #  | gesture                         | response(s)                 | target state                               | cursor                         | today  | after: rowCount                                   |
 * |----|---------------------------------|-----------------------------|--------------------------------------------|--------------------------------|--------|---------------------------------------------------|
 * |  1 | brush A [10, 40]                | filter                      | B, normal                                  | head                           | absent | 7                                                 |
 * |  2 | brush A                         | highlight / navigate / mirror | C / D / E                                | head                           | absent | absent                                            |
 * |  3 | brush A                         | (its own)                   | A                                          | head                           | absent | absent: a chart's own selection never filters it  |
 * |  4 | none                            | —                           | every view                                 | head                           | absent | absent, and no count is asked                     |
 * |  5 | brush A [100, 200]              | filter                      | B, the brush keeps nothing                 | head                           | absent | 0                                                 |
 * |  6 | pick B North, brush A           | filter + highlight          | C: B filters, A highlights                 | head                           | absent | 3: the highlight restricts nothing                |
 * |  7 | clear B                         | showAll / leave / excludeAll | C / D / E                                 | head                           | absent | absent / 3 / 0                                    |
 * |  8 | link A → C set to filter        | filter + filter             | C: A and B both filter                     | head                           | absent | the intersection                                  |
 * |  9 | link A → B set to none          | —                           | B                                          | head                           | absent | absent                                            |
 * | 10 | brush a layer on another table  | filter, narrowed            | the view's table lacks the column          | head                           | absent | every row of the table                            |
 * | 11 | pick, link mapped by hand       | filter                      | the mapped column is missing               | head                           | absent | absent (the window refuses)                       |
 * | 12 | brush a layer on another table  | filter, travelled           | joined by a declared relation              | head                           | absent | the rows the travelled match keeps                |
 * | 13 | chain A → B → C, brush A        | filter                      | B / C beyond B                             | head                           | absent | 7 / absent (one hop)                              |
 * | 14 | chain, then pick B              | filter                      | C, reached by B alone                      | head                           | absent | B's pick only                                     |
 * | 15 | cycle A ↔ B, brush A, pick B    | filter                      | each by the other's clause only            | head                           | absent | A: the pick; B: the brush                         |
 * | 16 | brush, pick, seek back          | filter                      | normal                                     | behind, same data              | absent | the count at that position                        |
 * | 17 | pick, act, refresh replaces rows, seek back | filter          | normal                                     | behind, data replaced since    | absent | absent: not judged, `time.notJudged` says why (`./pastCounts.session.test.ts`) |
 * | 18 | brush, rows arrive, seek back   | filter                      | a growing source                           | behind, fewer rows stamped     | absent | the count over the commit's extent                |
 * | 19 | brush A                         | filter                      | the engine refuses the count               | head                           | absent | absent, never 0                                   |
 * | 20 | the same position read twice    | filter                      | normal                                     | head                           | —      | counted once; again after the data moves          |
 * | 21 | pick on a plain view            | filter                      | a frame (reads only through its layers)    | head                           | absent | absent: no clause reaches its own address         |
 * | 22 | pick, the host's rows move      | filter                      | a table a host answers (no data version)   | head                           | absent | counted on every read, as the window counts       |
 * | 23 | a clear lands while a count is out | filter                   | normal                                     | moved during the read          | absent | that answer: no count; the next: C none, D 3, E 0 |
 * | 24 | overview() without the option   | filter                      | normal                                     | head                           | absent | absent, and no engine call beyond today's         |
 * | 25 | asked where no filter reaches   | highlight                   | normal                                     | head                           | absent | absent, and no await beyond today's               |
 * | 26 | pick, a runtime built by hand   | filter                      | no `hostTables` on the runtime             | head                           | absent | the window's count, asked on every read, kept never |
 * | 27 | `rowCounts` not exactly `true`  | filter                      | normal                                     | head                           | absent | absent for `1`, `'true'`, `{}`; served for `true` |
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, buildDashboardAsync, layerAddress } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { memoryProvider, type DataProvider, type EvaluateOptions, type Row } from '../data/index.js';
import { makeNetworkDef, nodesLayer, edgesLayer, NODES } from '../def/network.fixture.js';
import { keep, linkedDef, person, regionIs, SALES, unitsIn } from './rowCount.fixture.js';
import { createInteractionSession, type DispatchAction, type InteractionSession, type OverviewOptions } from './index.js';
import type { DashboardRuntime } from '../def/index.js';

async function act(s: InteractionSession, action: DispatchAction): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}
const brushA = (lo: number, hi: number): DispatchAction => ({ verb: 'filter', viewId: 'A', field: 'units', range: [lo, hi], cause: person('brush') });
const pickB = (region: string | null): DispatchAction => ({ verb: 'select', viewId: 'B', field: 'region', value: region, cause: person('pick') });

/** The option every count below is read with: an overview works counts out only when asked. */
const COUNTED = { rowCounts: true } as const;

/** Count asks and columns reads on the def's OWN `sales` engine (not a host's), by watching the provider the dashboard built. */
function spied(s: InteractionSession): { counts: () => number; columns: () => number } {
  const provider = (s as unknown as { runtime: { providerFor(table: string): DataProvider } }).runtime.providerFor('sales');
  const evaluate = vi.spyOn(provider, 'evaluate');
  const columns = vi.spyOn(provider, 'columns');
  return { counts: () => evaluate.mock.calls.filter(([, , options]) => options?.mode === 'count').length, columns: () => columns.mock.calls.length };
}

/** How many microtask turns a promise takes to settle: the same code path, the same number, every run. */
async function turns(promise: Promise<unknown>): Promise<number> {
  let settled = false;
  void promise.then(() => { settled = true; });
  let n = 0;
  while (!settled) {
    n += 1;
    await Promise.resolve();
  }
  return n;
}

/** Each view's served count; a view with none is absent from the map. */
async function counts(s: InteractionSession): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const v of (await s.overview(COUNTED)).views) if (v.rowCount !== undefined) out[v.viewId] = v.rowCount;
  return out;
}
/** What the chart's own window counts — the same law, asked through the read door. */
async function windowCount(s: InteractionSession, viewId: string): Promise<number | string> {
  const q = await s.viewQuery({ viewId });
  return q.ok ? q.count : q.reason;
}
/** Every served count equals its chart's window count. */
async function agreesWithWindows(s: InteractionSession): Promise<void> {
  for (const [viewId, n] of Object.entries(await counts(s))) expect(await windowCount(s, viewId), viewId).toBe(n);
}

describe('rows 1–9: one table, a link of every response', () => {
  it('row 1–3: a brush reaches B with a filter: B keeps 7; C, D, E (highlight, navigate, mirror) and A itself have no count', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, brushA(10, 40));
    expect(await counts(s)).toEqual({ B: keep(SALES, unitsIn(10, 40)) });
    expect(keep(SALES, unitsIn(10, 40))).toBe(7);
    await agreesWithWindows(s);
    const views = (await s.overview(COUNTED)).views;
    for (const v of views.filter((v) => v.viewId !== 'B')) expect('rowCount' in v, v.viewId).toBe(false);
  });

  it('row 4: with nothing selected no view has a count, and no count is asked for one', async () => {
    const asks = countingSales();
    const s = buildDashboard(linkedDef(), { providers: { sales: asks.provider } }).createSession();
    const before = asks.counts();
    expect(await counts(s)).toEqual({});
    expect(asks.counts() - before).toBe(1); // the overview's own `selectedRowCount`, and nothing for the views
  });

  it('row 5: a brush that keeps nothing serves 0, a real 0', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, brushA(100, 200));
    expect(await counts(s)).toEqual({ B: 0 });
    await agreesWithWindows(s);
  });

  it('row 6: a chart a filter and a highlight both reach is counted under the filter alone', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    const north = keep(SALES, regionIs('North'));
    expect(await counts(s)).toEqual({ B: 7, C: north, D: north, E: north });
    expect(s.clausesFor('C').map((c) => c.response).sort()).toEqual(['filter', 'highlight']); // both reach it
    await agreesWithWindows(s);
  });

  it('row 7: a clear lets C go (showAll), D keeps the pick (leave), E keeps nothing (excludeAll)', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, pickB('North'));
    await act(s, pickB(null));
    expect(await counts(s)).toEqual({ D: keep(SALES, regionIs('North')), E: 0 });
    await agreesWithWindows(s);
  });

  it('rows 8–9: a link edit moves the count: set to filter, C keeps the intersection; set to none, B has no count', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, pickB('South'));
    await act(s, brushA(10, 40));
    await act(s, { verb: 'link', source: 'A', kind: 'interval', target: 'C', response: 'filter', cause: person() });
    expect((await counts(s))['C']).toBe(keep(SALES, regionIs('South'), unitsIn(10, 40)));
    await act(s, { verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'none', cause: person() });
    expect('B' in (await counts(s))).toBe(false);
    await agreesWithWindows(s);
  });
});

// ── two tables ────────────────────────────────────────────────────────────────

const PLANETS = [
  { pl_name: 'K', radius_ref: 'ref-A', mass: 1 },
  { pl_name: 'T', radius_ref: 'ref-B', mass: 2 },
  { pl_name: 'H', radius_ref: 'ref-A', mass: 3 },
  { pl_name: 'G', radius_ref: 'ref-C', mass: 4 },
  { pl_name: 'U', radius_ref: null, mass: 5 },
];
const REFS = [{ ref: 'ref-A', year: 2011 }, { ref: 'ref-B', year: 2017 }, { ref: 'ref-C', year: 2009 }, { ref: 'ref-D', year: 2020 }];
const YEARS = layerAddress('by_year', 'references');
/** A plain view `list` on `planets` (the default table) and a layer on `references`; the relation only when asked. */
function twoTables(relation: boolean): DashboardDef {
  return {
    meta: { title: 'two tables' },
    data: { planets: { rows: PLANETS, key: 'pl_name' }, references: { rows: REFS, key: 'ref' } },
    actors: { list: { actor: 'user' }, by_year: { actor: 'user' } },
    encodings: [
      { viewId: 'list', chartKind: 'bar', channels: ['x'], initial: { x: 'mass' } },
      { viewId: 'by_year', chartKind: 'bar', channels: ['x', 'y'], layers: [{ layerId: 'references', table: 'references', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'year' } }] },
    ],
    ...(relation ? { relations: [{ from: { table: 'planets', column: 'radius_ref' }, to: { table: 'references', column: 'ref' } }] } : {}),
    defaultTable: 'planets',
  } as unknown as DashboardDef;
}
const brushYears: DispatchAction = { verb: 'filter', viewId: YEARS, field: 'year', range: [2010, 2018], cause: person('the 2010s') };

describe('rows 10–12: narrowed, mapped and travelled filters', () => {
  it('row 10: a filter on a column the chart\'s table lacks filters nothing there, so the chart keeps every row', async () => {
    const s = buildDashboard(twoTables(false)).createSession();
    await act(s, brushYears);
    expect(s.clausesFor('list')).toEqual([expect.objectContaining({ from: YEARS, response: 'filter' })]);
    expect(await counts(s)).toEqual({ list: PLANETS.length });
    await agreesWithWindows(s);
  });

  it('row 11: a link mapped by hand onto a column the table lacks: the window refuses, so no count is served', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, { verb: 'link', source: 'B', kind: 'point', target: 'C', response: 'filter', mapping: [{ from: 'region', to: 'zone' }], cause: person() });
    await act(s, pickB('North'));
    expect(await windowCount(s, 'C')).toBe('engine');
    const served = await counts(s);
    expect('C' in served).toBe(false);
    expect(served).toEqual({ D: 3, E: 3 }); // the other charts are still counted
  });

  it('row 12: a filter that travelled a relation is counted as it arrived: the planets whose reference is from the 2010s', async () => {
    const s = buildDashboard(twoTables(true)).createSession();
    await act(s, brushYears);
    const refs = new Set(REFS.filter((r) => r.year >= 2010 && r.year <= 2018).map((r) => r.ref));
    expect(await counts(s)).toEqual({ list: PLANETS.filter((p) => p.radius_ref !== null && refs.has(p.radius_ref)).length });
    expect(s.clausesFor('list')[0]?.via).toBeDefined();
    await agreesWithWindows(s);
  });
});

describe('rows 13–15: a chain and a cycle', () => {
  const chained = (edges: readonly [string, string][]): DashboardDef => ({ ...linkedDef(), links: edges.flatMap(([source, target]) => (['point', 'interval'] as const).map((kind) => ({ source, kind, target, response: 'filter' }))) } as unknown as DashboardDef);

  it('rows 13–14: A → B → C: a brush on A counts B and not C (one hop); a pick on B then counts C by the pick alone', async () => {
    const s = buildDashboard(chained([['A', 'B'], ['B', 'C']])).createSession();
    await act(s, brushA(10, 40));
    expect(await counts(s)).toEqual({ B: keep(SALES, unitsIn(10, 40)) });
    await act(s, pickB('East'));
    expect(await counts(s)).toEqual({ B: keep(SALES, unitsIn(10, 40)), C: keep(SALES, regionIs('East')) });
    await agreesWithWindows(s);
  });

  it('row 15: A ↔ B: each chart is counted under the other\'s clause only', async () => {
    const s = buildDashboard(chained([['A', 'B'], ['B', 'A']])).createSession();
    await act(s, brushA(10, 40));
    await act(s, pickB('West'));
    expect(await counts(s)).toEqual({ A: keep(SALES, regionIs('West')), B: keep(SALES, unitsIn(10, 40)) });
    await agreesWithWindows(s);
  });
});

/** A carrier over rows the test moves; each move is a new version, read by `dash.refresh`. */
function carrierOf(first: readonly Row[]): { readonly carrier: SourceAdapter; readonly land: (rows: readonly Row[]) => void } {
  let current = { rows: first, version: 1 };
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({
      capabilities: { live: false, pushdown: false as const },
      snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: `v${current.version}`, retrievedAt: 'now' }),
      close: async () => {},
    }),
  };
  return { carrier, land: (rows) => { current = { rows, version: current.version + 1 }; } };
}
const sourced = (growing: boolean): DashboardDef => ({ ...linkedDef(), data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales', ...(growing ? { arrival: 'growing' } : {}) }, key: 'id' } } } as unknown as DashboardDef);

describe('rows 16–18: behind the head', () => {
  it('row 16: seek back over the same data: the count at that position, and back at the head the head\'s', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    const brush = await act(s, brushA(10, 40));
    await act(s, brushA(10, 20));
    s.seek(brush);
    expect(await counts(s)).toEqual({ B: 7 });
    await agreesWithWindows(s);
    s.seek(s.head!);
    expect(await counts(s)).toEqual({ B: keep(SALES, unitsIn(10, 20)) });
  });

  it('row 17: the data replaced since: no count is judged there, and the overview says why (the whole case table is `./pastCounts.session.test.ts`)', async () => {
    const { carrier, land } = carrierOf(SALES);
    const dash = await buildDashboardAsync(sourced(false), { sources: [carrier] });
    const s = dash.createSession();
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    land(SALES.slice(0, 6));
    expect((await dash.refresh()).tables['sales']).toMatchObject({ changed: true });
    s.seek(pick);
    const o = await s.overview(COUNTED);
    expect(o.time.viewingPast).toBe(true);
    expect(o.views.find((v) => v.viewId === 'C')).not.toHaveProperty('rowCount');
    expect(s.log.records.find((r) => r.id === pick)?.data?.['sales']).not.toBe(o.sources['sales']?.version); // the commit was made over other rows
    expect(o.selectedRowCount).toBeNull(); // the whole-dashboard count is not judged there either
    expect(o.time.notJudged).toEqual([{ table: 'sales', reason: 'data-replaced' }]);
    expect(await counts(s)).toEqual({});
  });

  it('row 18: a growing source, rows arrived after the brush: behind, the count is over the rows the commit stamped', async () => {
    const { carrier, land } = carrierOf(SALES.slice(0, 8));
    const dash = await buildDashboardAsync(sourced(true), { sources: [carrier] });
    const s = dash.createSession();
    const brush = await act(s, brushA(10, 60));
    expect(await counts(s)).toEqual({ B: keep(SALES.slice(0, 8), unitsIn(10, 60)) });
    land(SALES);
    await dash.refresh(['sales']);
    expect(await counts(s), 'the rows arrived at the head, under the same cursor: counted again').toEqual({ B: keep(SALES, unitsIn(10, 60)) });
    await act(s, pickB('North'));
    s.seek(brush);
    expect(await counts(s)).toEqual({ B: keep(SALES.slice(0, 8), unitsIn(10, 60)) });
    await agreesWithWindows(s);
    s.seek(s.head!);
    expect((await counts(s))['B']).toBe(keep(SALES, unitsIn(10, 60)));
  });
});

/** A `sales` provider that counts every `evaluate` in count mode, and can be told to refuse those with clauses. */
function countingSales(): { provider: DataProvider; counts: () => number; columns: () => number; refuse: (on: boolean) => void } {
  const real = memoryProvider(SALES, { tableName: 'sales' });
  let counted = 0;
  let described = 0;
  let refusing = false;
  const provider: DataProvider = {
    ...real,
    columns: async (table) => {
      described++;
      return real.columns(table);
    },
    evaluate: async (table, clause, options?: EvaluateOptions) => {
      if (options?.mode === 'count') {
        counted++;
        if (refusing && clause !== null) return { ok: false, engine: 'memory', operation: 'evaluate', reason: 'no-backend-connection', detail: 'the test refuses counts' };
      }
      return real.evaluate(table, clause, options);
    },
  };
  return { provider, counts: () => counted, columns: () => described, refuse: (on) => { refusing = on; } };
}

describe('rows 19–20: an engine that refuses, and a position read twice', () => {
  it('row 19: an engine that refuses the count: no count is served (and no 0 in its place)', async () => {
    const asks = countingSales();
    const s = buildDashboard(linkedDef(), { providers: { sales: asks.provider } }).createSession();
    await act(s, brushA(10, 40));
    asks.refuse(true);
    const o = await s.overview(COUNTED);
    expect(o.views.some((v) => 'rowCount' in v)).toBe(false);
    expect(o.selectedRowCount).toBeNull(); // the same engine, the same refusal
    asks.refuse(false);
    expect(await counts(s)).toEqual({ B: 7 }); // a refusal is not kept: the next read asks again
  });

  it('row 20: the same position is counted once; after the data moves it is counted again; one columns read per table per pass', async () => {
    const s = buildDashboard(linkedDef()).createSession(); // the def's own rows: every change to them moves the position's key
    const asks = spied(s);
    await act(s, pickB('North')); // reaches C, D, E with a filter
    let before = asks.counts();
    let described = asks.columns();
    expect(await counts(s)).toEqual({ C: 3, D: 3, E: 3 });
    expect(asks.counts() - before).toBe(1 + 3); // `selectedRowCount`, then one per reached chart
    const firstColumns = asks.columns() - described;
    before = asks.counts();
    described = asks.columns();
    expect(await counts(s)).toEqual({ C: 3, D: 3, E: 3 });
    expect(asks.counts() - before).toBe(1); // only `selectedRowCount`: the charts' counts were kept
    const keptColumns = asks.columns() - described;
    expect(firstColumns - keptColumns).toBe(1); // three charts on one table: one columns read for all of them
    // another position, then back: one position is kept, so it is counted again
    const pick = s.cursor()!;
    await act(s, pickB('South'));
    await counts(s);
    s.seek(pick);
    before = asks.counts();
    expect(await counts(s)).toEqual({ C: 3, D: 3, E: 3 });
    expect(asks.counts() - before).toBe(1 + 3);
  });

  it('row 20: data that moves under the same cursor is counted again', async () => {
    const { carrier, land } = carrierOf(SALES);
    const dash = await buildDashboardAsync(sourced(false), { sources: [carrier] });
    const s = dash.createSession();
    await act(s, pickB('North'));
    expect(await counts(s)).toEqual({ C: 3, D: 3, E: 3 });
    land([...SALES, { id: 'r13', region: 'North', units: 65, price: 10 }]);
    await dash.refresh();
    expect(await counts(s)).toEqual({ C: 4, D: 4, E: 4 });
  });
});

describe('row 21: a frame', () => {
  it('a frame reads only through its layers: no clause reaches its own address, so it has no count; the plain view a layer filters does', async () => {
    const def = makeNetworkDef([nodesLayer, edgesLayer], {
      actors: { net: { actor: 'user', label: 'Disease network' }, list: { actor: 'user' } },
      encodings: [{ viewId: 'net', chartKind: 'network', channels: ['x', 'y'], layers: [nodesLayer, edgesLayer] }, { viewId: 'list', chartKind: 'bar', channels: ['x'], initial: { x: 'group' } }],
    } as never);
    const s = buildDashboard(def).createSession();
    await act(s, { verb: 'select', viewId: layerAddress('net', 'nodes'), field: 'group', value: 'viral', cause: person() });
    await act(s, { verb: 'select', viewId: 'list', field: 'group', value: 'viral', cause: person() });
    expect(s.clausesFor('net')).toEqual([]);
    expect(await counts(s)).toEqual({ list: NODES.filter((n) => n.group === 'viral').length });
  });
});

describe('rows 22–25: who pays, when, and a count from another position', () => {
  it('row 22: a table a host answers (no data version) is counted on every read, so rows moved behind the host are counted as the window counts them', async () => {
    let inner = memoryProvider(SALES, { tableName: 'sales' });
    const host = new Proxy(inner, { get: (_target, key) => { const value = (inner as unknown as Record<PropertyKey, unknown>)[key]; return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(inner) : value; } });
    const s = buildDashboard(linkedDef(), { providers: { sales: host } }).createSession();
    await act(s, pickB('North'));
    expect(await counts(s)).toEqual({ C: 3, D: 3, E: 3 });
    inner = memoryProvider([...SALES, { id: 'r13', region: 'North', units: 65, price: 10 }], { tableName: 'sales' }); // the host's rows move; no version says so
    expect(await counts(s)).toEqual({ C: 4, D: 4, E: 4 });
    expect(await windowCount(s, 'C')).toBe(4);
    expect((await s.overview(COUNTED)).selectedRowCount).toBe(4);
  });

  it('row 23: a gesture that lands while a count is out: that answer serves no count from the old position; the next read counts the new one', async () => {
    const real = memoryProvider(SALES, { tableName: 'sales' });
    let passed = 0;
    let held: () => void = () => {};
    let holding: () => void = () => {};
    const isHolding = new Promise<void>((resolve) => { holding = resolve; });
    const host: DataProvider = {
      ...real,
      evaluate: async (table, clause, options?: EvaluateOptions) => {
        // after the pick, let the overview's own `selectedRowCount` through, then hold the first chart's count
        if (options?.mode === 'count' && armed && passed++ === 1) {
          holding();
          await new Promise<void>((resolve) => { held = resolve; });
        }
        return real.evaluate(table, clause, options);
      },
    };
    let armed = false;
    const s = buildDashboard(linkedDef(), { providers: { sales: host } }).createSession();
    await act(s, pickB('North')); // C (showAll), D (leave), E (excludeAll) are filtered by B
    armed = true;
    const pending = s.overview(COUNTED);
    await isHolding;
    await act(s, pickB(null)); // the clear lands while C's count is out
    held();
    const o = await pending;
    expect(o.views.filter((v) => v.rowCount !== undefined)).toEqual([]); // never C 3, D 3, E 3 from the pick
    expect(await counts(s)).toEqual({ D: 3, E: 0 }); // after the clear: C released, D held by `leave`, E keeps nothing
  });

  it('row 24: an overview that does not ask carries no count and asks the engine nothing more', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    const asks = spied(s);
    await act(s, pickB('North'));
    let before = asks.counts();
    const plain = await s.overview();
    expect(plain.views.some((v) => 'rowCount' in v)).toBe(false);
    expect(asks.counts() - before).toBe(1); // `selectedRowCount`'s, as before the key existed
    before = asks.counts();
    await s.overview(COUNTED);
    expect(asks.counts() - before).toBe(1 + 3);
  });

  it('row 25: asked at a position no filter reaches, the overview awaits nothing for counts: it settles in the turns an overview that does not ask takes', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, brushA(10, 40)); // reaches B …
    await act(s, { verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'highlight', cause: person() }); // … and no longer with a filter
    expect(await counts(s)).toEqual({});
    const plain = await turns(s.overview());
    const asked = await turns(s.overview(COUNTED));
    expect(asked).toBe(plain);
    await act(s, { verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'filter', cause: person() });
    expect(await turns(s.overview(COUNTED))).toBeGreaterThan(await turns(s.overview())); // the control: a count IS awaited where one is owed
  });
});

describe('rows 26–27: a runtime built by hand, and the option only when it is `true`', () => {
  it('row 26: a runtime without `hostTables` still compiles and counts: the window\'s count, asked on every read, kept never', async () => {
    const built = (buildDashboard(linkedDef()).createSession() as unknown as { runtime: DashboardRuntime }).runtime;
    const { hostTables: _dropped, ...byHand } = built; // compiles only while the field is optional
    expect('hostTables' in byHand).toBe(false);
    const s = createInteractionSession(byHand);
    const asks = spied(s);
    await act(s, pickB('North'));
    for (let read = 0; read < 2; read += 1) {
      const before = asks.counts();
      expect(await counts(s)).toEqual({ C: 3, D: 3, E: 3 });
      expect(asks.counts() - before, `read ${read + 1}`).toBe(1 + 3); // the def's inline rows carry no data version: nothing is kept
    }
    await agreesWithWindows(s);
  });

  it('row 27: only `rowCounts: true` counts; `1`, `\'true\'` and `{}` do not', async () => {
    const s = buildDashboard(linkedDef()).createSession();
    await act(s, pickB('North'));
    for (const rowCounts of [1, 'true', {}]) {
      const o = await s.overview({ rowCounts } as unknown as OverviewOptions);
      expect(o.views.some((v) => 'rowCount' in v), JSON.stringify(rowCounts)).toBe(false);
    }
    expect((await s.overview({ rowCounts: true })).views.filter((v) => v.rowCount !== undefined).length).toBe(3);
  });
});
