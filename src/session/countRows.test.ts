/**
 * `countRows` — the rows one view keeps under the clauses that reach it and, with a field, how many of them hold a
 * value in that column. The oracle is the fixture's rows, filtered here by hand. A read: nothing lands and no gap is
 * filed.
 */
import { describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../fdr/rng.js';
import { holdsValue } from '../data/describeTable.js';
import { buildDashboard } from '../def/index.js';
import { keep, linkedDef, person, regionIs, SALES, type SaleRow } from './rowCount.fixture.js';
import { COUNT_ROWS_READ_LIMIT, type InteractionSession } from './index.js';

/** The fixture's rows with `price` left empty (null, or no cell at all) on every third row. */
const HOLED = SALES.map((r, i) => (i % 3 === 0 ? { ...r, price: null } : i % 3 === 1 && i > 6 ? (({ price: _, ...rest }) => rest)(r) : r));
const holds = (row: Record<string, unknown>): boolean => row['price'] !== null && row['price'] !== undefined;

const pickB = (region: string) => ({ verb: 'select', viewId: 'B', field: 'region', value: region, cause: person('pick') }) as const;
const brushA = (lo: number, hi: number) => ({ verb: 'filter', viewId: 'A', field: 'units', range: [lo, hi], cause: person('brush') }) as const;
const fresh = (rows: readonly Record<string, unknown>[] = HOLED): InteractionSession => buildDashboard(linkedDef(rows)).createSession();
const stateOf = (s: InteractionSession): string => JSON.stringify({ commits: s.commits('anywhere'), gaps: s.gaps(), cursor: s.cursor() });

describe('countRows', () => {
  it('a whole view: every row it keeps, under what reaches it, its own clause excluded', async () => {
    const s = fresh();
    expect(await s.countRows({ viewId: 'C' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: 12, of: 12 });
    await s.dispatch(pickB('North'));
    const north = keep(SALES, regionIs('North'));
    expect(await s.countRows({ viewId: 'C' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: north, of: north });
    // B's own pick does not reach B
    expect(await s.countRows({ viewId: 'B' })).toMatchObject({ rows: 12, of: 12 });
  });

  it('a column: how many of the view\'s rows hold a value in it, null and a missing cell both counted as none', async () => {
    const s = fresh();
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: HOLED.filter(holds).length, of: 12 });
    expect(await s.countRows({ viewId: 'C', field: 'region' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: 12, of: 12 });
    await s.dispatch(brushA(10, 40));
    const inRange = HOLED.filter((r) => (r['units'] as number) >= 10 && (r['units'] as number) <= 40);
    expect(await s.countRows({ viewId: 'B', field: 'price' })).toEqual({ ok: true, viewId: 'B', table: 'sales', rows: inRange.filter(holds).length, of: inRange.length });
  });

  it('agrees with a hand count for any brush and any pick (generated, seeded)', async () => {
    const random = mulberry32(20261210);
    const REGIONS = [undefined, 'North', 'South', 'East', 'West'] as const;
    for (let run = 0; run < 25; run++) {
      const s = fresh();
      const [a, b] = [Math.floor(random() * 61), Math.floor(random() * 61)];
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const region = REGIONS[Math.floor(random() * REGIONS.length)];
      await s.dispatch(brushA(lo, hi));
      if (region !== undefined) await s.dispatch(pickB(region));
      // C is reached by A's range as a highlight (no filter) and by B's pick as a filter; B by A's range as a filter
      const kept = HOLED.filter((r) => region === undefined || (r as SaleRow).region === region);
      expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: kept.filter(holds).length, of: kept.length });
      const ranged = HOLED.filter((r) => (r['units'] as number) >= lo && (r['units'] as number) <= hi);
      expect(await s.countRows({ viewId: 'B', field: 'price' })).toEqual({ ok: true, viewId: 'B', table: 'sales', rows: ranged.filter(holds).length, of: ranged.length });
    }
  });

  it('"holds a value" is the library\'s one rule (`holdsValue`): NaN and an invalid Date hold none', async () => {
    const rows = SALES.map((r, i) => ({ ...r, note: [Number.NaN, 1, null, undefined][i % 4] })).map((r, i) => (i % 4 === 3 ? (({ note: _, ...rest }) => rest)(r) : r));
    // NaN, 1, null, no cell in turn: only the 1 holds a value
    expect(await fresh(rows).countRows({ viewId: 'C', field: 'note' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: 3, of: 12 });
    const dates = SALES.map((r, i) => ({ ...r, note: i % 2 === 0 ? new Date('nonsense') : new Date(0) }));
    expect(await fresh(dates).countRows({ viewId: 'C', field: 'note' })).toMatchObject({ rows: 6, of: 12 });
  });

  it('agrees with `holdsValue` over any cells (generated, seeded)', async () => {
    const random = mulberry32(20261211);
    const CELLS: readonly unknown[] = [null, undefined, Number.NaN, new Date('nope'), new Date(0), 0, 1, -1, Number.POSITIVE_INFINITY, '', 'x', false, true];
    for (let run = 0; run < 25; run++) {
      // the first row always names the column (the memory engine reads its columns off the first row); later rows may leave it out
      const rows = SALES.map((r, i) => (i > 0 && random() < 0.15 ? r : { ...r, note: CELLS[Math.floor(random() * CELLS.length)] }));
      const region = ['North', 'South', undefined][Math.floor(random() * 3)];
      const s = fresh(rows);
      if (region !== undefined) await s.dispatch(pickB(region));
      const kept = rows.filter((r) => region === undefined || r.region === region);
      expect(await s.countRows({ viewId: 'C', field: 'note' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: kept.filter((r) => holdsValue((r as Record<string, unknown>)['note'])).length, of: kept.length });
    }
  });

  it('the memory engine reads the column\'s cells, at most COUNT_ROWS_READ_LIMIT of them, and judges each one', async () => {
    const s = fresh();
    const asking = s as unknown as { ask(...a: unknown[]): Promise<unknown> };
    const spy = vi.spyOn(asking, 'ask');
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toMatchObject({ rows: HOLED.filter(holds).length, of: 12 });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![3]).toEqual({ mode: 'rows', columns: ['price'], limit: COUNT_ROWS_READ_LIMIT });
    expect(COUNT_ROWS_READ_LIMIT).toBe(100_000);
  });

  it('past the read limit the column is not judged, in words that name the limit — never a count of part of the rows', async () => {
    const s = fresh();
    const asking = s as unknown as { ask(...a: unknown[]): Promise<unknown> };
    vi.spyOn(asking, 'ask').mockResolvedValue({ sql: '', count: COUNT_ROWS_READ_LIMIT + 1, rows: [{ price: 1 }] });
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: 'over-limit',
      note: 'the view keeps 100,001 rows, past the 100,000 cells a look at a column reads on this engine, so how many hold a value in "price" was not counted' });
    // an engine that hands back fewer cells than it counted (its own cap) is not judged either, and says so
    vi.spyOn(asking, 'ask').mockResolvedValue({ sql: '', count: 12, rows: [{ price: 1 }] });
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: 'over-limit',
      note: 'the engine handed back 1 of the view\'s 12 rows, so how many hold a value in "price" was not counted' });
  });

  it('an engine that runs SQL lands NaN and an invalid Date as NULL, so two counts are exact there: no cell is read', async () => {
    const s = fresh();
    const internal = s as unknown as { viewClauses(q: unknown): Promise<Record<string, unknown>>; ask(...a: unknown[]): Promise<unknown> };
    const real = await internal.viewClauses({ viewId: 'C' });
    const provider = real['provider'] as { capabilities: Record<string, unknown> };
    vi.spyOn(internal, 'viewClauses').mockResolvedValue({ ...real, provider: Object.assign(Object.create(provider), { capabilities: { ...provider.capabilities, canEvaluateSQL: true } }) });
    const spy = vi.spyOn(internal, 'ask').mockResolvedValueOnce({ sql: '', count: 12 }).mockResolvedValueOnce({ sql: '', count: 5 });
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: 7, of: 12 });
    expect(spy.mock.calls.map((c) => c[3])).toEqual([{ mode: 'count' }, { mode: 'count' }]);
    expect((spy.mock.calls[1]![2] as unknown[]).at(-1)).toEqual({ kind: 'point', field: 'price', value: null });
    // either count refused: not judged, never half a count
    spy.mockReset();
    spy.mockResolvedValueOnce({ sql: '', count: 12 }).mockResolvedValueOnce({ ok: false, rejected: 'no' });
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: 'count-refused' });
  });

  it('is a read: the record is what it was, however often it is asked', async () => {
    const s = fresh();
    await s.dispatch(pickB('North'));
    const before = stateOf(s);
    for (let i = 0; i < 3; i++) await s.countRows({ viewId: 'C', field: 'price' });
    await s.countRows({ viewId: 'C' });
    await s.countRows({ viewId: 'nowhere' });
    expect(stateOf(s)).toBe(before);
  });

  const getterRan = { count: 0 };
  const withGetter = Object.defineProperty({ viewId: 'C' }, 'field', { get: () => (getterRan.count += 1, 'price'), enumerable: true });
  const throwing = new Proxy({}, { getOwnPropertyDescriptor: () => { throw new Error('caller code'); } });
  const BAD = 'countRows takes { viewId, field? }: viewId is a text, field a text when given, and each is plain data (no getter)';
  const REFUSALS: readonly (readonly [string, unknown, Record<string, unknown>])[] = [
    ['a null query', null, { ok: false, reason: 'bad-query', rejected: BAD }],
    ['a list', ['C', 'price'], { ok: false, reason: 'bad-query', rejected: BAD }],
    ['a view that is not a text', { viewId: 3 }, { ok: false, reason: 'bad-query', rejected: BAD }],
    ['a field that is not a text', { viewId: 'C', field: 4 }, { ok: false, reason: 'bad-query', rejected: BAD }],
    ['a field behind a getter (not run)', withGetter, { ok: false, reason: 'bad-query', rejected: BAD }],
    ['a Proxy whose trap throws', throwing, { ok: false, reason: 'bad-query', rejected: BAD }],
    ['an unknown view, with the closest', { viewId: 'c' }, { ok: false, reason: 'unknown-view', rejected: 'no declared view "c"', nearest: [{ viewId: 'C' }] }],
    ['an unknown view, nothing close', { viewId: 'nowhere', field: 'price' }, { ok: false, reason: 'unknown-view', rejected: 'no declared view "nowhere"' }],
    ['an unknown field, with the closest', { viewId: 'C', field: 'prcie' }, { ok: false, reason: 'unknown-field', rejected: 'no column "prcie" in table "sales"', nearest: [{ field: 'price' }] }],
    ['an unknown field, nothing close', { viewId: 'C', field: 'zzzzzz' }, { ok: false, reason: 'unknown-field', rejected: 'no column "zzzzzz" in table "sales"' }],
  ];
  for (const [name, query, want] of REFUSALS) {
    it(`${name} is refused as a value, files nothing`, async () => {
      const s = fresh();
      const before = stateOf(s);
      const answer = await s.countRows(query as never);
      expect(answer).toEqual(want);
      expect(stateOf(s)).toBe(before);
    });
  }

  it('a field given as undefined is the whole view; no getter of the caller\'s is run', async () => {
    expect(await fresh().countRows({ viewId: 'C', field: undefined })).toMatchObject({ ok: true, rows: 12, of: 12 });
    await fresh().countRows(withGetter as never);
    expect(getterRan.count).toBe(0);
  });

  it('a view the window door refuses is refused in its words; a count the engine refuses is count-refused', async () => {
    const s = fresh();
    const internal = s as unknown as { viewClauses(q: unknown): Promise<unknown> };
    vi.spyOn(internal, 'viewClauses').mockResolvedValueOnce({ ok: false, reason: 'frame', rejected: 'reads only through its layers' });
    expect(await s.countRows({ viewId: 'C' })).toEqual({ ok: false, reason: 'frame', rejected: 'reads only through its layers' });
    const asking = s as unknown as { ask(...a: unknown[]): Promise<unknown> };
    vi.spyOn(asking, 'ask').mockResolvedValue({ ok: false, rejected: 'no' });
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: 'count-refused' });
    expect(await s.countRows({ viewId: 'C' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: 'count-refused' });
    expect(s.gaps()).toEqual([]);
  });

  it('a table whose columns cannot be listed: the field is not judged by column, and the counts are asked', async () => {
    const s = fresh();
    const internal = s as unknown as { viewClauses(q: unknown): Promise<Record<string, unknown>> };
    const real = await internal.viewClauses({ viewId: 'C' });
    vi.spyOn(internal, 'viewClauses').mockResolvedValueOnce({ ...real, columns: { rejected: 'the engine lists no columns' } });
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: HOLED.filter(holds).length, of: 12 });
  });

  it('a refresh while the counts were out is refused: they would be counts of rows that are gone', async () => {
    const MOVED = { ok: false, reason: 'version-moved', rejected: 'table "sales" was refreshed while the rows were counted — ask again' };
    /** A session whose table moves after its first version read; on an engine that runs SQL when `sql`. */
    const moving = async (sql: boolean): Promise<InteractionSession> => {
      const s = fresh();
      const internal = s as unknown as { sourceVersion(table: string): string | null; viewClauses(q: unknown): Promise<Record<string, unknown>>; ask(...a: unknown[]): Promise<unknown> };
      if (sql) {
        const reach = await internal.viewClauses({ viewId: 'C' });
        const provider = reach['provider'] as { capabilities: Record<string, unknown> };
        vi.spyOn(internal, 'viewClauses').mockResolvedValue({ ...reach, provider: Object.assign(Object.create(provider), { capabilities: { ...provider.capabilities, canEvaluateSQL: true } }) });
        vi.spyOn(internal, 'ask').mockResolvedValue({ sql: '', count: 12 });
      }
      const real = internal.sourceVersion.bind(s);
      let calls = 0;
      // the window door reads the version once before the count; with that door stood in for (`sql`), the first read is the check after it
      const first = sql ? 0 : 1;
      vi.spyOn(internal, 'sourceVersion').mockImplementation((t) => (++calls > first ? 'moved' : real(t)));
      return s;
    };
    // a column on the memory engine (cells read), a whole view (one count), a column on an engine that runs SQL (two counts)
    expect(await (await moving(false)).countRows({ viewId: 'C', field: 'price' })).toEqual(MOVED);
    expect(await (await moving(false)).countRows({ viewId: 'C' })).toEqual(MOVED);
    expect(await (await moving(true)).countRows({ viewId: 'C', field: 'price' })).toEqual(MOVED);
  });

  it('a rows answer that carries no rows is read as none: an empty view holds no value', async () => {
    const s = fresh();
    const asking = s as unknown as { ask(...a: unknown[]): Promise<unknown> };
    vi.spyOn(asking, 'ask').mockResolvedValue({ sql: '', count: 0 });
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', rows: 0, of: 0 });
  });

  it('behind the head over rows it cannot judge, it says which, and counts nothing', async () => {
    const s = fresh();
    const internal = s as unknown as { position: { unreadBy(table: string, clauses: unknown): unknown[] } };
    vi.spyOn(internal.position, 'unreadBy').mockReturnValue([{ table: 'sales', reason: 'data-replaced' }]);
    expect(await s.countRows({ viewId: 'C', field: 'price' })).toEqual({ ok: true, viewId: 'C', table: 'sales', notJudged: [{ table: 'sales', reason: 'data-replaced' }] });
  });
});
