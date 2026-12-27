/**
 * A COUNT AT A PAST POSITION WHOSE DATA WAS REPLACED SINCE IS NOT JUDGED, AND
 * THE ANSWER SAYS WHY — through the real path: `buildDashboardAsync` (a source
 * the test swaps) → session → `dispatch` / `seek` / `dash.refresh` →
 * `overview({ rowCounts: true })` and `viewQuery`.
 *
 * "today" is main `89eb629`. "served" = the count over the rows that
 * position's commit saw (the test's own filter, `keep`). "not judged" =
 * `views[].rowCount` and `analyses[].selectedRows` absent, `selectedRowCount`
 * `null`, `time.notJudged` = `[{ table, reason }]`, and `viewQuery` serving
 * today's rows under that position's clauses, marked `notJudged`.
 *
 * | #  | source kind              | since the commit                                   | cursor                 | today                    | after                                        |
 * |----|--------------------------|----------------------------------------------------|------------------------|--------------------------|----------------------------------------------|
 * | A3 | inline                   | the caller edits its own rows array after build    | behind                 | served (rows copied)     | served                                       |
 * | A4 | inline                   | a refresh                                          | behind                 | served                   | served                                       |
 * | B1 | versioned                | nothing                                            | head, behind, branch   | served                   | served                                       |
 * | B2 | versioned                | a refresh with the same version                    | behind                 | served                   | served                                       |
 * | B3 | versioned                | replaced                                           | head                   | served over today        | served over today (the present)              |
 * | B4 | versioned                | replaced                                           | behind                 | served over today (wrong)| not judged, `data-replaced`                  |
 * | B5 | versioned                | replaced                                           | another branch's commit| served over today (wrong)| not judged                                   |
 * | B6 | versioned                | equal rows under a new version                     | behind                 | served                   | not judged (the record cannot tell)          |
 * | B7 | versioned                | replaced twice, back to the original version       | behind                 | served                   | served                                       |
 * | B8 | versioned                | replaced twice, the original rows, a new version   | behind                 | served                   | not judged                                   |
 * | B9 | versioned                | replaced, then back to the head                    | head                   | served                   | served, no fact                              |
 * | C1 | growing (stamped)        | grew                                               | head                   | every landed row         | the same                                     |
 * | C2 | growing                  | grew                                               | behind                 | the commit's extent      | the same, all three counts and `viewQuery`   |
 * | C3 | growing                  | a refresh that is not an append                    | —                      | refused by the source    | the same                                     |
 * | D1 | host provider, no version| the host's rows move                               | behind                 | served over today        | served over today: nothing to compare        |
 * | E1 | versioned                | a formula column defined, then redefined           | behind                 | served                   | served: not a data replacement               |
 * | F2 | replay, stamped log      | the dashboard holds another version                | behind / head          | served over today        | not judged / served                          |
 * | F3 | replay, no data stamp    | the source is versioned                            | behind / head / behind | served                   | `version-unknown` / served / `version-unknown`                |
 * | F5 | replay, no extents       | the dashboard's source grows, at another version   | behind                 | served at an invented extent | no extent written; not judged            |
 * | F6 | replay, extents stamped  | the dashboard's source does not grow, another version | behind              | served at the extent     | not judged (rows not an append)              |
 * | H1 | versioned                | replaced; a claim on the commit                    | —                      | the claim `data-replaced`| the same word as the counts' fact            |
 * | I1 | a second sourced table   | nothing (every table stamped)                      | behind                 | `viewQuery` unmarked     | unmarked: byte-identical but for the stamp   |
 * | I2 | a second sourced table   | nothing; the record holds no stamp for it (3.x log)| behind                 | `viewQuery` unmarked     | `viewQuery` marked `version-unknown`; no count reads it, so the overview's fact does not list it |
 *
 * F1 (replay over the same data equals live at every position) and live =
 * replay over every refresh kind are the property (`./pastCounts.property.test.ts`);
 * byte identity at the head and behind over the same data is
 * `./pastCounts.bytes.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { memoryProvider, type Row } from '../data/index.js';
import { keep, linkedDef, person, regionIs, SALES, unitsIn, type SaleRow } from './rowCount.fixture.js';
import type { DispatchAction, InteractionSession, Overview } from './index.js';
import { allCalculations } from '../calculations/index.js';

async function act(s: InteractionSession, action: DispatchAction): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}
const brushA = (lo: number, hi: number): DispatchAction => ({ verb: 'filter', viewId: 'A', field: 'units', range: [lo, hi], cause: person('brush') });
const pickB = (region: string): DispatchAction => ({ verb: 'select', viewId: 'B', field: 'region', value: region, cause: person('pick') });

/** A source the test swaps: `land(rows)` serves new rows under the next version, or under the version named. */
function carrierOf(first: readonly Row[]): { readonly carrier: SourceAdapter; readonly land: (rows: readonly Row[], version?: string) => void } {
  let current = { rows: first, version: 'v1' };
  let n = 1;
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({
      capabilities: { live: false, pushdown: false as const },
      snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }),
      close: async () => {},
    }),
  };
  return { carrier, land: (rows, version) => { current = { rows, version: version ?? `v${++n}` }; } };
}
/** The linked fixture over a source, with one declared analysis (so `analyses[].selectedRows` is served). */
const sourcedDef = (growing = false, extra: Record<string, unknown> = {}): DashboardDef => ({
  ...linkedDef(),
  data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales', ...(growing ? { arrival: 'growing' } : {}) }, key: 'id' }, ...extra },
  analyses: { revenue: { builtin: 'formula', expression: 'units * price', name: 'revenue', table: 'sales' } },
} as unknown as DashboardDef);

async function sourced(first: readonly Row[] = SALES, growing = false) {
  const { carrier, land } = carrierOf(first);
  const dash = await buildDashboardAsync(sourcedDef(growing), { analyses: allCalculations, sources: [carrier] });
  return { dash, s: dash.createSession(), land: async (rows: readonly Row[], version?: string) => { land(rows, version); return (await dash.refresh(['sales'])).tables['sales']; } };
}

/** What a reader is served at the cursor, the counts only. */
interface Read {
  readonly selectedRowCount: number | null;
  readonly selectedRows: readonly (number | undefined)[];
  readonly rowCounts: Readonly<Record<string, number>>;
  readonly notJudged?: Overview['time']['notJudged'];
  readonly windowC: { readonly count: number; readonly notJudged?: unknown } | string;
}
async function read(s: InteractionSession): Promise<Read> {
  const o = await s.overview({ rowCounts: true });
  const rowCounts: Record<string, number> = {};
  for (const v of o.views) if (v.rowCount !== undefined) rowCounts[v.viewId] = v.rowCount;
  const q = await s.viewQuery({ viewId: 'C' });
  return {
    selectedRowCount: o.selectedRowCount,
    selectedRows: o.analyses.map((a) => a.selectedRows),
    rowCounts,
    ...(o.time.notJudged !== undefined ? { notJudged: o.time.notJudged } : {}),
    windowC: q.ok ? { count: q.count, ...(q.notJudged !== undefined ? { notJudged: q.notJudged } : {}) } : q.reason,
  };
}
/** Served over `rows`, the rows that position's commit saw, with a pick of `region` in force (C, D and E each filtered by it). */
const servedPick = (rows: readonly SaleRow[], region: string): Read => {
  const n = keep(rows, regionIs(region));
  return { selectedRowCount: n, selectedRows: [n], rowCounts: { C: n, D: n, E: n }, windowC: { count: n } };
};
/** Not judged; the window reads `today` under the pick, marked. */
const notJudgedPick = (today: readonly SaleRow[], region: string, reason: 'data-replaced' | 'version-unknown' = 'data-replaced'): Read => ({
  selectedRowCount: null,
  selectedRows: [undefined],
  rowCounts: {},
  notJudged: [{ table: 'sales', reason }],
  windowC: { count: keep(today, regionIs(region)), notJudged: [{ table: 'sales', reason }] },
});

const REPLACED = SALES.slice(0, 6);

describe('A: inline rows never move', () => {
  it('A3, A4: the caller editing its own rows array after build, and a refresh, move nothing a past position reads', async () => {
    const rows = SALES.map((r) => ({ ...r }));
    const dash = buildDashboard({ ...linkedDef(rows), analyses: sourcedDef().analyses } as unknown as DashboardDef, { analyses: allCalculations });
    const s = dash.createSession();
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    rows.splice(0, 6); // the caller's own array: the dashboard copied its rows at build
    await dash.refresh();
    s.seek(pick);
    expect(await read(s)).toEqual(servedPick(SALES, 'North'));
  });
});

describe('B: a versioned source', () => {
  it('B1: nothing moved: served at the head, behind it and on another branch', async () => {
    const { s } = await sourced();
    const pick = await act(s, pickB('North'));
    expect(await read(s)).toEqual(servedPick(SALES, 'North'));
    await act(s, brushA(10, 40));
    s.seek(pick);
    expect(await read(s)).toEqual(servedPick(SALES, 'North'));
    const south = await act(s, pickB('South')); // acting behind the head starts a branch
    s.seek(pick);
    expect(await read(s)).toEqual(servedPick(SALES, 'North'));
    s.seek(south);
    expect(await read(s)).toEqual(servedPick(SALES, 'South'));
  });

  it('B2: a refresh that brings the same version is not a replacement', async () => {
    const { s, land } = await sourced();
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    await land(SALES, 'v1');
    s.seek(pick);
    expect(await read(s)).toEqual(servedPick(SALES, 'North'));
  });

  it('B3, B4, B9: replaced: the head reads today\'s rows; behind it no count is judged and the answer says why; back at the head, served again', async () => {
    const { s, land } = await sourced();
    const pick = await act(s, pickB('North'));
    expect((await read(s)).rowCounts).toEqual({ C: 3, D: 3, E: 3 });
    await land(REPLACED);
    expect(await read(s), 'B3: the head is the present').toEqual(servedPick(REPLACED, 'North'));
    await act(s, brushA(10, 40));
    s.seek(pick);
    expect(await read(s), 'B4').toEqual(notJudgedPick(REPLACED, 'North'));
    const window = await s.viewQuery({ viewId: 'C' });
    expect(window.ok && window.rows.map((r) => r['id'])).toEqual(REPLACED.filter(regionIs('North')).map((r) => r.id)); // today's rows, under that position's pick
    s.seek(s.head!);
    const back = await read(s);
    expect(back.notJudged, 'B9').toBeUndefined();
    expect(back.selectedRowCount).toBe(keep(REPLACED, regionIs('North'), unitsIn(10, 40)));
  });

  it('B5: a commit on another branch, made before the replacement, is not judged', async () => {
    const { s, land } = await sourced();
    const pick = await act(s, pickB('North'));
    const brush = await act(s, brushA(10, 40));
    s.seek(pick);
    await act(s, pickB('South')); // the new branch is the head now
    await land(REPLACED);
    s.seek(brush);
    expect((await s.overview()).time.viewingPast).toBe(true);
    const r = await read(s);
    expect(r.selectedRowCount).toBeNull();
    expect(r.rowCounts).toEqual({});
    expect(r.notJudged).toEqual([{ table: 'sales', reason: 'data-replaced' }]);
  });

  it('B6, B8: the same rows under a new version are not judged: the record names the version, not the rows', async () => {
    const { s, land } = await sourced();
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    await land(SALES);
    s.seek(pick);
    expect(await read(s), 'B6').toEqual(notJudgedPick(SALES, 'North'));
    await land(REPLACED);
    await land(SALES);
    expect(await read(s), 'B8').toEqual(notJudgedPick(SALES, 'North'));
  });

  it('B7: replaced twice and back to the original version: the position reads its own rows again', async () => {
    const { s, land } = await sourced();
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    await land(REPLACED);
    s.seek(pick);
    expect((await read(s)).notJudged).toEqual([{ table: 'sales', reason: 'data-replaced' }]);
    await land(SALES, 'v1');
    expect(await read(s)).toEqual(servedPick(SALES, 'North'));
  });
});

describe('C: a growing source reads the extent its commit stamped (#125), unchanged', () => {
  it('C1, C2: at the head every landed row; behind, the stamped prefix — the three counts and the window alike, and no fact', async () => {
    const { s, land } = await sourced(SALES.slice(0, 8), true);
    const pick = await act(s, pickB('North'));
    await land(SALES);
    expect(await read(s), 'C1').toEqual(servedPick(SALES, 'North'));
    await act(s, brushA(10, 60));
    s.seek(pick);
    expect(await read(s), 'C2').toEqual(servedPick(SALES.slice(0, 8), 'North'));
  });

  it('C3: a refresh that is not an append is refused by the source, and a past position reads as before', async () => {
    const { s, land } = await sourced(SALES.slice(0, 8), true);
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 60));
    expect(await land(SALES.slice(0, 4))).toMatchObject({ refused: true, reason: 'not-growing' });
    s.seek(pick);
    expect(await read(s)).toEqual(servedPick(SALES.slice(0, 8), 'North'));
  });
});

describe('D: a table a host answers has no version to compare', () => {
  it('D1: behind the head it is served over the host\'s rows now, as before: the library cannot know they moved', async () => {
    let inner = memoryProvider(SALES, { tableName: 'sales' });
    const host = new Proxy(inner, { get: (_t, key) => { const v = (inner as unknown as Record<PropertyKey, unknown>)[key]; return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(inner) : v; } });
    const s = buildDashboard({ ...linkedDef(), analyses: sourcedDef().analyses } as unknown as DashboardDef, { analyses: allCalculations, providers: { sales: host } }).createSession();
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    inner = memoryProvider(REPLACED, { tableName: 'sales' });
    s.seek(pick);
    expect(await read(s)).toEqual(servedPick(REPLACED, 'North'));
  });
});

describe('E: a formula column is not a data replacement', () => {
  it('E1: a formula defined, then redefined: a position before both is served', async () => {
    const { s } = await sourced();
    const pick = await act(s, pickB('North'));
    for (const expression of ['units * 2', 'units * 3']) {
      const r = await s.dispatch({ verb: 'analyze', analysisId: 'twice', def: { builtin: 'formula', expression, name: 'twice', table: 'sales' }, cause: person(expression) });
      expect(r.ok && r.analysis?.materialized).toEqual(['twice']);
    }
    const o = await s.overview();
    expect(o.columns['sales']?.some((c) => c.field === 'twice')).toBe(true);
    s.seek(pick);
    const n = keep(SALES, regionIs('North'));
    expect(await read(s)).toEqual({ ...servedPick(SALES, 'North'), selectedRows: [n, n] }); // the act declared a second analysis
  });
});

describe('F: a replayed log is judged by its own stamps', () => {
  const serialized = (s: InteractionSession): string => JSON.stringify(s.log.records);

  it('F2, F4: a stamped log replayed over data at another version: behind the head not judged; at the head served', async () => {
    const walk = await sourced();
    const pick = await act(walk.s, pickB('North'));
    await act(walk.s, brushA(10, 40));
    const { carrier } = carrierOf(REPLACED);
    const later = (await buildDashboardAsync(sourcedDef(), { analyses: allCalculations, sources: [{ ...carrier, open: async (...a: Parameters<SourceAdapter['open']>) => { const h = await carrier.open(...a); return { ...h, snapshot: async () => ({ ...(await h.snapshot()), version: 'v9' }) }; } }] })).createSession();
    expect((await later.replay(serialized(walk.s))).ok).toBe(true);
    later.seek(pick);
    expect(await read(later)).toEqual(notJudgedPick(REPLACED, 'North'));
    later.seek(later.head!);
    expect((await read(later)).selectedRowCount).toBe(keep(REPLACED, regionIs('North'), unitsIn(10, 40)));
  });

  it('F3: a log whose records name no data version, replayed over a versioned source: `version-unknown`, the claim reader\'s word', async () => {
    const walk = await sourced();
    const pick = await act(walk.s, pickB('North'));
    const head = await act(walk.s, pickB('South'));
    const unstamped = JSON.stringify(walk.s.log.records.map(({ data: _data, ...rest }) => rest));
    const { s } = await sourced();
    expect((await s.replay(unstamped)).ok).toBe(true);
    s.seek(pick);
    expect(await read(s)).toEqual(notJudgedPick(SALES, 'North', 'version-unknown'));
    s.seek(head);
    expect(await read(s)).toEqual(servedPick(SALES, 'South'));
    s.seek(pick);
    expect(await read(s)).toEqual(notJudgedPick(SALES, 'North', 'version-unknown'));
  });

  it('F5: a replay stamps nothing the record did not hold: a log recorded over a plain source, replayed over a growing one at another version, gets no extent, and is not judged', async () => {
    const walk = await sourced();
    const pick = await act(walk.s, pickB('North'));
    await act(walk.s, brushA(10, 40));
    const later = await sourced(REPLACED, true);
    await later.land(REPLACED, 'v7');
    expect((await later.s.replay(serialized(walk.s))).ok).toBe(true);
    expect(later.s.log.records.map((r) => r.extents)).toEqual([undefined, undefined]);
    later.s.seek(pick);
    expect(await read(later.s)).toEqual(notJudgedPick(REPLACED, 'North'));
  });

  it('F6: a growing log replayed over a source that does not grow, at another version: a stamped extent is not read, since those rows are not an append', async () => {
    const walk = await sourced(SALES.slice(0, 8), true);
    const pick = await act(walk.s, pickB('North'));
    await walk.land(SALES);
    await act(walk.s, brushA(10, 40));
    expect(walk.s.log.records.map((r) => r.extents)).toEqual([{ sales: 8 }, { sales: 12 }]);
    const later = await sourced(REPLACED);
    await later.land(REPLACED, 'v7');
    expect((await later.s.replay(serialized(walk.s))).ok).toBe(true);
    later.s.seek(pick);
    expect(await read(later.s)).toEqual(notJudgedPick(REPLACED, 'North'));
  });
});

describe('H: one vocabulary with the claim reader', () => {
  it('H1: a claim on the commit and the counts at it say the same word', async () => {
    const { s, land } = await sourced();
    const pick = await act(s, pickB('North'));
    const r = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', record: { text: '3 in the north', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: pick, claim: { measure: 'rows', value: 3 } }] }, cause: person('write') });
    expect(r.ok).toBe(true);
    await land(REPLACED);
    const check = (await s.overview()).notes[0]!.prose[0]!.refs[0]!.check;
    s.seek(pick);
    const fact = (await read(s)).notJudged;
    expect(check).toEqual({ status: 'not-checked', at: pick, reason: 'data-replaced' });
    expect(fact).toEqual([{ table: 'sales', reason: check?.status === 'not-checked' ? check.reason : 'none' }]);
  });
});

describe('I: a second sourced table', () => {
  const twoTables = async () => {
    const { carrier } = carrierOf(SALES);
    const def = { ...sourcedDef(), data: { ...(sourcedDef().data as object), regions: { source: { format: 'rows', via: 'http', at: 'https://example.test/regions' }, key: 'id' } } } as unknown as DashboardDef;
    const build = async () => (await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] })).createSession();
    const s = await build();
    const pick = await act(s, pickB('North'));
    await act(s, brushA(10, 40));
    return { s, pick, build };
  };

  it('I1: every commit stamps every sourced table, so behind the head over the same data nothing is marked', async () => {
    const { s, pick } = await twoTables();
    expect(s.log.records.map((r) => Object.keys(r.data ?? {}))).toEqual([['sales', 'regions'], ['sales', 'regions']]);
    s.seek(pick);
    const window = await s.viewQuery({ table: 'regions', viewId: null });
    expect(window.ok && 'notJudged' in window).toBe(false);
    expect(await read(s)).toEqual(servedPick(SALES, 'North'));
  });

  it('I2: a record that holds no stamp for the second table (a 3.x log) is `version-unknown` there: the window says so; no count reads it, so the overview\'s fact does not list it', async () => {
    const { s, pick, build } = await twoTables();
    const old = s.log.records.map((r) => ({ ...r, data: { sales: r.data!['sales']! } }));
    const r = await build();
    expect((await r.replay(JSON.stringify(old))).ok).toBe(true);
    r.seek(pick);
    const window = await r.viewQuery({ table: 'regions', viewId: null });
    expect(window.ok && window.notJudged).toEqual([{ table: 'regions', reason: 'version-unknown' }]);
    expect(await read(r)).toEqual(servedPick(SALES, 'North'));
    r.seek(r.head!);
    const atHead = await r.viewQuery({ table: 'regions', viewId: null });
    expect(atHead.ok && 'notJudged' in atHead).toBe(false);
  });
});
