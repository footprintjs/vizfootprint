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

  // F8: every refusal is a value, never a throw; it files nothing and runs no caller code
  const getterRan = { count: 0 };
  const withGetter = Object.defineProperty({ viewId: 'C', field: 'region' }, 'value', { get: () => (getterRan.count += 1, 'North'), enumerable: true });
  const throwing = new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error('caller code'); } });
  const REFUSALS: readonly (readonly [string, unknown, Record<string, unknown>])[] = [
    ['a null query', null, { ok: false, reason: 'bad-query' }],
    ['a list', ['C', 'region', 'North'], { ok: false, reason: 'bad-query' }],
    ['no value', { viewId: 'C', field: 'region' }, { ok: false, reason: 'bad-query' }],
    ['a view that is not a text', { viewId: 3, field: 'region', value: 'North' }, { ok: false, reason: 'bad-query' }],
    ['a value behind a getter (not run)', withGetter, { ok: false, reason: 'bad-query' }],
    ['a Proxy whose trap throws', throwing, { ok: false, reason: 'bad-query' }],
    ['a record value', { viewId: 'C', field: 'region', value: {} }, { ok: false, reason: 'not-a-value', rejected: 'a mark is one value — a text, a finite number or true/false; a record is none' }],
    ['a list value', { viewId: 'C', field: 'region', value: [1, 2] }, { ok: false, reason: 'not-a-value', rejected: 'a mark is one value — a text, a finite number or true/false; a list is none' }],
    ['NaN', { viewId: 'C', field: 'region', value: Number.NaN }, { ok: false, reason: 'not-a-value', rejected: 'a mark is one value — a text, a finite number or true/false; NaN is none' }],
    ['a null value', { viewId: 'C', field: 'region', value: null }, { ok: false, reason: 'not-a-value', rejected: 'a mark is one value — a text, a finite number or true/false; null is none' }],
    ['an undefined value', { viewId: 'C', field: 'region', value: undefined }, { ok: false, reason: 'not-a-value', rejected: 'a mark is one value — a text, a finite number or true/false; undefined is none' }],
    ['a function value', { viewId: 'C', field: 'region', value: () => 'West' }, { ok: false, reason: 'not-a-value', rejected: 'a mark is one value — a text, a finite number or true/false; a function is none' }],
    ['an infinite value', { viewId: 'C', field: 'region', value: Number.POSITIVE_INFINITY }, { ok: false, reason: 'not-a-value', rejected: 'a mark is one value — a text, a finite number or true/false; Infinity is none' }],
    ['an unknown view, with the closest', { viewId: 'c', field: 'region', value: 'x' }, { ok: false, reason: 'unknown-view', rejected: 'no declared view "c"', nearest: [{ viewId: 'C' }] }],
    ['an unknown view, nothing close', { viewId: 'nowhere', field: 'region', value: 'x' }, { ok: false, reason: 'unknown-view', rejected: 'no declared view "nowhere"' }],
    ['an unknown field, with the closest', { viewId: 'C', field: 'regoin', value: 'x' }, { ok: false, reason: 'unknown-field', rejected: 'no column "regoin" in table "sales"', nearest: [{ field: 'region' }] }],
    ['an unknown field, nothing close', { viewId: 'C', field: 'zzzzzz', value: 'x' }, { ok: false, reason: 'unknown-field', rejected: 'no column "zzzzzz" in table "sales"' }],
  ];
  for (const [name, query, want] of REFUSALS) {
    it(`${name} is refused as a value, files nothing`, async () => {
      const s = fresh();
      const before = stateOf(s);
      const answer = await s.countMark(query as never);
      expect(answer).toMatchObject(want);
      if (want['nearest'] === undefined) expect('nearest' in answer).toBe(false);
      expect(stateOf(s)).toBe(before);
    });
  }

  it('no getter of the caller\'s is run', async () => {
    await fresh().countMark(withGetter as never);
    expect(getterRan.count).toBe(0);
  });

  it('a value of a kind the column cannot hold is refused in the words a select of it is refused in', async () => {
    const s = fresh();
    const said = await buildDashboard(linkedDef()).createSession().dispatch({ verb: 'select', viewId: 'A', field: 'units', value: 'many', cause: person('pick') });
    const detail = (said as { rejection: { detail: string } }).rejection.detail;
    expect(await s.countMark({ viewId: 'A', field: 'units', value: 'many' })).toEqual({ ok: false, reason: 'unaddressable-value', rejected: detail });
    expect(s.gaps()).toEqual([]);
  });

  it('a view the window door refuses is refused in its words; a count the engine refuses is count-refused', async () => {
    const s = fresh();
    const internal = s as unknown as { viewClauses(q: unknown): Promise<unknown> };
    vi.spyOn(internal, 'viewClauses').mockResolvedValueOnce({ ok: false, reason: 'frame', rejected: 'reads only through its layers' });
    expect(await s.countMark({ viewId: 'C', field: 'region', value: 'x' })).toEqual({ ok: false, reason: 'frame', rejected: 'reads only through its layers' });
    const asking = s as unknown as { ask(...a: unknown[]): Promise<unknown> };
    vi.spyOn(asking, 'ask').mockResolvedValue({ ok: false, rejected: 'no' });
    expect(await s.countMark({ viewId: 'C', field: 'region', value: 'x' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: 'count-refused' });
    expect(s.gaps()).toEqual([]);
  });

  it('a table whose columns cannot be listed: the field and the value are not judged by column, and the count is asked', async () => {
    const s = fresh();
    const internal = s as unknown as { viewClauses(q: unknown): Promise<Record<string, unknown>> };
    const real = await internal.viewClauses({ viewId: 'C' });
    vi.spyOn(internal, 'viewClauses').mockResolvedValueOnce({ ...real, columns: { rejected: 'the engine lists no columns' } });
    const counted = await s.countMark({ viewId: 'C', field: 'region', value: 'West' });
    expect(counted).toMatchObject({ ok: true, viewId: 'C', table: 'sales' });
    expect(counted).toEqual(await s.countMark({ viewId: 'C', field: 'region', value: 'West' }));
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
