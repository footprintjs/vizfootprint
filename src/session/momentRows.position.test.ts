/**
 * A STEP'S ROWS ARE THE ROWS THAT STOOD AT ITS COMMIT — read on a real session whose source grows or is replaced,
 * against the test's own filter over the made-up rows (`./rowCount.fixture.ts` · `keep`), never the library's.
 *
 * | case | before | after |
 * |---|---|---|
 * | a growing source: the step picked North over 8 rows, 4 arrived since, the cursor at the head | today's North rows, `r9` included, nothing said | North of the 8 rows the commit recorded; each view counts what it draws of them now |
 * | the same, the cursor behind at an earlier step over 8 rows | — | the same rows; each view counts within the rows both then and now |
 * | a versioned source replaced since the step (North and South swapped) | today's North rows (South then), nothing said | refused `data-replaced`, in words |
 * | the cursor behind, before a replacement; the step cited after it | the rows, with `notJudged: data-replaced` about the CURSOR | the rows (the step stood on today's data), nothing said about the cursor |
 * | a real walk in force at the step | (a hand port only) | refused `walk`, in a moment's words |
 * | nothing moved | — | the answer `savedRows` gives for the same conditions |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, layerAddress } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { makeNetworkDef, NETWORK_RELATIONS } from '../def/network.fixture.js';
import type { Row } from '../data/index.js';
import { keep, linkedDef, person, regionIs, SALES, unitsIn, type SaleRow } from './rowCount.fixture.js';
import type { DispatchAction, InteractionSession, MomentRowsResult } from './index.js';

async function act(s: InteractionSession, action: DispatchAction): Promise<string> {
  const r = await s.dispatch(action);
  if (!r.ok || r.commit === undefined) throw new Error(`act refused: ${JSON.stringify(r)}`);
  return r.commit.id;
}
const pickB = (region: string | null): DispatchAction => ({ verb: 'select', viewId: 'B', field: 'region', value: region, cause: person('pick') });
const brushA = (lo: number, hi: number): DispatchAction => ({ verb: 'filter', viewId: 'A', field: 'units', range: [lo, hi], cause: person('brush') });

/** A carrier over rows the test moves; each move is a new version, read by `dash.refresh`. */
function carrierOf(first: readonly Row[]): { readonly carrier: SourceAdapter; readonly land: (rows: readonly Row[]) => void } {
  let current = { rows: first, version: 1 };
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({
      capabilities: { live: false, pushdown: false as const },
      snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: `v${String(current.version)}`, retrievedAt: 'now' }),
      close: async () => {},
    }),
  };
  return { carrier, land: (rows) => { current = { rows, version: current.version + 1 }; } };
}
const sourced = (growing: boolean): DashboardDef => ({ ...linkedDef(), data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales', ...(growing ? { arrival: 'growing' } : {}) }, key: 'id' } } } as unknown as DashboardDef);
/** The same rows with North and South swapped: a refresh that replaces what a region names. */
const SWAPPED: SaleRow[] = SALES.map((r) => ({ ...r, region: r.region === 'North' ? 'South' : r.region === 'South' ? 'North' : r.region }));
/** The test's own ids: the rows `conditions` keep. */
const ids = (rows: readonly SaleRow[], ...conditions: readonly ((row: SaleRow) => boolean)[]): string[] => rows.filter((row) => conditions.every((c) => c(row))).map((r) => r.id);
const ok = (r: MomentRowsResult): Extract<MomentRowsResult, { ok: true }> => {
  if (!r.ok) throw new Error(r.rejected);
  return r;
};
const drawnOn = (r: Extract<MomentRowsResult, { ok: true }>, viewId: string): unknown => r.views.find((v) => v.viewId === viewId);

describe('rowsAt reads the rows as they stood at the cited commit', () => {
  it('a growing source: rows that arrived after the step are never its rows, at the head or behind', async () => {
    const { carrier, land } = carrierOf(SALES.slice(0, 8));
    const dash = await buildDashboardAsync(sourced(true), { sources: [carrier] });
    const s = dash.createSession();
    const before = await act(s, brushA(5, 60));
    const step = await act(s, pickB('North'));
    land(SALES);
    await dash.refresh(['sales']);
    await act(s, pickB(null));
    const then = SALES.slice(0, 8);
    // at the head: the 8 rows the step stood on, not the 12 that have landed
    const atHead = ok(await s.rowsAt(step));
    expect(atHead.rowIds).toEqual(ids(then, regionIs('North')));
    expect(atHead.rowIds).not.toContain('r9');
    expect(atHead).not.toHaveProperty('notJudged');
    // each view counts what it draws now of those rows: C keeps them all (B's pick is cleared, `showAll`)
    expect(drawnOn(atHead, 'C')).toMatchObject({ held: 2, drawn: keep(then, regionIs('North')) });
    // behind, at a step that stood on the same 8 rows: the same rows, every view within them
    s.seek(before);
    const behind = ok(await s.rowsAt(step));
    expect(behind.rowIds).toEqual(atHead.rowIds);
    expect(drawnOn(behind, 'A')).toMatchObject({ held: 2, drawn: keep(then, regionIs('North'), unitsIn(5, 60)) });
  });

  it('a versioned source replaced since the step: refused in words, never today\'s rows', async () => {
    const { carrier, land } = carrierOf(SALES);
    const dash = await buildDashboardAsync(sourced(false), { sources: [carrier] });
    const s = dash.createSession();
    const step = await act(s, pickB('North'));
    expect(ok(await s.rowsAt(step)).rowIds).toEqual(ids(SALES, regionIs('North')));
    land(SWAPPED);
    await dash.refresh();
    await act(s, pickB(null));
    expect(await s.rowsAt(step)).toEqual({ ok: false, commitId: step, reason: 'data-replaced', rejected: 'the rows of "sales" were replaced since this step, so the rows it picked are not known' });
  });

  it('the cursor behind, before a replacement: the step cited after it is read on its own data, and nothing is said about the cursor', async () => {
    const { carrier, land } = carrierOf(SALES);
    const dash = await buildDashboardAsync(sourced(false), { sources: [carrier] });
    const s = dash.createSession();
    const old = await act(s, brushA(5, 60));
    land(SWAPPED);
    await dash.refresh();
    const step = await act(s, pickB('North'));
    await act(s, pickB(null));
    s.seek(old);
    const read = ok(await s.rowsAt(step));
    expect(read.rowIds).toEqual(ids(SWAPPED, regionIs('North')));
    expect(read).not.toHaveProperty('notJudged');
    expect(drawnOn(read, 'C')).toMatchObject({ held: 3, drawn: 3 });
    // the cursor's own read still says its rows are not the ones it stood on: that is the cursor's, not the step's
    expect((await s.overview()).time.notJudged).toEqual([{ table: 'sales', reason: 'data-replaced' }]);
  });

  it('nothing moved: the answer savedRows gives for the same conditions', async () => {
    const { carrier } = carrierOf(SALES);
    const dash = await buildDashboardAsync(sourced(false), { sources: [carrier] });
    const s = dash.createSession();
    const step = await act(s, pickB('North'));
    const saved = s.saveSelection('north', { conditions: [{ viewId: 'B', kind: 'point', field: 'region', value: 'North' }] });
    if (!saved.ok) throw new Error(saved.rejected);
    await act(s, pickB(null));
    const { ok: _a, savedId: _b, name: _c, ...picture } = (await s.savedRows(saved.saved.id)) as Extract<Awaited<ReturnType<InteractionSession['savedRows']>>, { ok: true }>;
    const { ok: _d, commitId: _e, ...moment } = ok(await s.rowsAt(step));
    expect(moment).toEqual(picture);
  });
});

describe('rowsAt — a real walk in force at the step', () => {
  it('is refused, in a moment\'s words, never walked again by a pointer', async () => {
    const s = buildDashboard(makeNetworkDef(undefined, { defaultTable: 'edges', relations: NETWORK_RELATIONS, capabilities: [{ viewId: 'net', canProbe: true, encodings: ['neighbourhood'] }] })).createSession();
    const walk = await act(s, { verb: 'select', viewId: layerAddress('net', 'edges'), field: 'source', seed: 'cold', cause: person('walk') } as DispatchAction);
    expect(s.log.records.find((r) => r.id === walk)).toMatchObject({ kind: 'neighbourhood' });
    expect(await s.rowsAt(walk)).toEqual({
      ok: false,
      commitId: walk,
      reason: 'walk',
      rejected: `its condition on "${layerAddress('net', 'edges')}" is a walk, asked over the rows of that step, and a pointer does not walk it again`,
    });
  });
});
