/**
 * `countMark` — one mark of one view, counted under the clauses that reach the view, of the view's rows.
 * The oracle is the fixture's rows, filtered here by hand. A read: nothing lands and no gap is filed.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard, buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import type { Row } from '../data/index.js';
import { keep, linkedDef, person, regionIs, SALES } from './rowCount.fixture.js';
import type { InteractionSession } from './index.js';

const pickB = (region: string) => ({ verb: 'select', viewId: 'B', field: 'region', value: region, cause: person('pick') }) as const;
const brushA = (lo: number, hi: number) => ({ verb: 'filter', viewId: 'A', field: 'units', range: [lo, hi], cause: person('brush') }) as const;
const fresh = (): InteractionSession => buildDashboard(linkedDef()).createSession();
const stateOf = (s: InteractionSession): string => JSON.stringify({ commits: s.commits('anywhere'), gaps: s.gaps(), cursor: s.cursor() });

describe('countMark', () => {
  it('counts the mark under what reaches the view, its own clause excluded, of the view\'s rows', async () => {
    const s = fresh();
    const north = keep(SALES, regionIs('North')).toString();
    expect(await s.countMark({ viewId: 'C', field: 'region', value: 'North' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: Number(north), of: SALES.length });
    await s.dispatch(pickB('North'));
    // C is filtered by B's pick: of = the North rows; B's own pick does not reach B
    expect(await s.countMark({ viewId: 'C', field: 'region', value: 'North' })).toMatchObject({ rows: Number(north), of: Number(north) });
    expect(await s.countMark({ viewId: 'C', field: 'region', value: 'South' })).toMatchObject({ rows: 0, of: Number(north) });
    expect(await s.countMark({ viewId: 'B', field: 'region', value: 'South' })).toMatchObject({ rows: keep(SALES, regionIs('South')), of: SALES.length });
    await s.dispatch(brushA(10, 30));
    const inRange = SALES.filter((r) => r.units >= 10 && r.units <= 30);
    expect(await s.countMark({ viewId: 'B', field: 'region', value: 'South' })).toMatchObject({ rows: inRange.filter((r) => r.region === 'South').length, of: inRange.length });
  });

  it('is a read: the record is what it was, however often it is asked', async () => {
    const s = fresh();
    await s.dispatch(pickB('North'));
    const before = stateOf(s);
    for (let i = 0; i < 3; i++) await s.countMark({ viewId: 'C', field: 'region', value: 'East' });
    await s.countMark({ viewId: 'nowhere', field: 'region', value: 'East' });
    expect(stateOf(s)).toBe(before);
  });

  it('a view the window door refuses is refused in its words; a column the engine cannot count is count-refused', async () => {
    const s = fresh();
    expect(await s.countMark({ viewId: 'nowhere', field: 'region', value: 'x' })).toMatchObject({ ok: false, reason: 'unknown-view' });
    expect(await s.countMark({ viewId: 'C', field: 'no-such-column', value: 'x' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: 'count-refused' });
    expect(s.gaps()).toEqual([]);
  });

  it('a refresh while the counts were out is refused: they would be counts of rows that are gone', async () => {
    const s = fresh();
    const internal = s as unknown as { sourceVersion(table: string): string | null };
    const real = internal.sourceVersion.bind(s);
    let calls = 0;
    vi.spyOn(internal, 'sourceVersion').mockImplementation((t) => (++calls > 1 ? 'moved' : real(t)));
    expect(await s.countMark({ viewId: 'C', field: 'region', value: 'North' })).toEqual({ ok: false, reason: 'version-moved', rejected: 'table "sales" was refreshed while the mark was counted — ask again' });
  });

  it('behind the head over replaced rows, it says which table it cannot judge, and counts nothing', async () => {
    let current = { rows: SALES as readonly Row[], version: 'v1' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({
        capabilities: { live: false, pushdown: false as const },
        snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }),
        close: async () => {},
      }),
    };
    const def = { ...linkedDef(), data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } } } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(def, { sources: [carrier] });
    const s = dash.createSession();
    const r = await s.dispatch(pickB('North'));
    await s.dispatch(brushA(10, 40));
    current = { rows: SALES.slice(0, 6), version: 'v2' };
    await dash.refresh(['sales']);
    s.seek(r.ok ? r.commit!.id : '');
    expect(await s.countMark({ viewId: 'C', field: 'region', value: 'North' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: [{ table: 'sales', reason: 'data-replaced' }] });
  });
});
