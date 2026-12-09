/**
 * A RANGE END THAT LEAVES ITS VALUE OUT, through the session: the door, the
 * record's bytes, the rows kept, and every door that carries a recorded range
 * on — replay, a branch, a saved selection, a selection brought over, a link.
 *
 * The rows are the fixture's 40 dresses (`price = 50 + 2i + (i mod 5)`); the
 * oracle for "which rows" is written out here by the predicate's own words
 * (`>=`, `>`), never by the code under test.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { makeDashboardDef, SAMPLE_ROWS } from './dashboard.fixture.js';
import type { Cause } from '../cause/index.js';
import type { FilterRange } from './types.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a range' };
const fresh = () => buildDashboard(makeDashboardDef()).createSession();
const prices = SAMPLE_ROWS.map((r) => r.price as number);
const ids = (rows: readonly Record<string, unknown>[]): string[] => rows.map((r) => r.id as string).sort();
const idsWhere = (keep: (p: number) => boolean): string[] => SAMPLE_ROWS.filter((r) => keep(r.price as number)).map((r) => r.id as string).sort();

// a price on the data, so a left-out end visibly drops a row: 60 is row 5's price
const AT = prices[5]!;
const HI = prices[20]!;

const filter = (range: unknown, s = fresh()) => s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: range as FilterRange, cause });

describe('the door takes an end that leaves its value out, and the record keeps it', () => {
  it.each([
    { range: [AT, HI], keep: (p: number) => p >= AT && p <= HI, sql: `("price" BETWEEN ${AT} AND ${HI})` },
    { range: [AT, { exclusive: HI }], keep: (p: number) => p >= AT && p < HI, sql: `(("price" >= ${AT}) AND ("price" < ${HI}))` },
    { range: [{ exclusive: AT }, HI], keep: (p: number) => p > AT && p <= HI, sql: `(("price" > ${AT}) AND ("price" <= ${HI}))` },
    { range: [{ exclusive: AT }, { exclusive: HI }], keep: (p: number) => p > AT && p < HI, sql: `(("price" > ${AT}) AND ("price" < ${HI}))` },
    { range: [{ exclusive: AT }, null], keep: (p: number) => p > AT, sql: `("price" > ${AT})` },
    { range: [null, { exclusive: AT }], keep: (p: number) => p < AT, sql: `("price" < ${AT})` },
    { range: [AT, null], keep: (p: number) => p >= AT, sql: `("price" BETWEEN ${AT} AND NULL)` },
  ])('$range keeps the rows the words say, and records the value as given', async ({ range, keep, sql }) => {
    const s = fresh();
    const r = await filter(range, s);
    expect(r.ok).toBe(true);
    const record = s.log.records.at(-1)!;
    expect(record).toMatchObject({ kind: 'interval', field: 'price', value: range, predicateSQL: sql });
    expect(ids(await s.selectedRows())).toEqual(idsWhere(keep));
  });

  it('an empty range is accepted and keeps nothing', async () => {
    for (const range of [[AT, { exclusive: AT }], [{ exclusive: AT }, { exclusive: AT }], [{ exclusive: AT }, AT]]) {
      const s = fresh();
      expect((await filter(range, s)).ok).toBe(true);
      expect(await s.selectedRows()).toEqual([]);
    }
  });

  it.each([
    { range: [AT, { exclusive: HI, x: 2 }], says: 'the high end of the range: an end that leaves its value out is { exclusive: value } with no other key' },
    { range: [{ exclusive: null }, HI], says: 'the low end of the range: an end that leaves its value out holds one value, never null' },
    { range: [{ inclusive: AT }, HI], says: 'the low end of the range: each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out' },
    { range: [AT, Object.defineProperty({}, 'exclusive', { value: HI, enumerable: false })], says: 'the high end of the range: an end that leaves its value out holds its value as an ordinary property' },
    { range: [AT, { exclusive: Number.NaN }], says: 'the high end of the range: an end that leaves its value out holds a finite number — send null alone for no bound on that side' },
    { range: [{ exclusive: Number.NEGATIVE_INFINITY }, HI], says: 'the low end of the range: an end that leaves its value out holds a finite number' },
    { range: [AT, { exclusive: Number.POSITIVE_INFINITY }], says: 'the high end of the range: an end that leaves its value out holds a finite number' },
    { range: [AT, { exclusive: {} }], says: 'the high end of the range: an end that leaves its value out holds one plain value (a string, number, boolean or date)' },
  ])('refuses a malformed end by name: $says', async ({ range, says }) => {
    const s = fresh();
    const r = await filter(range, s);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.rejection).toMatchObject({ code: 'guard-failed' });
    expect(r.rejection.detail).toContain(says);
    expect(s.log.records).toHaveLength(0);
  });

  it('a marker holding the other kind of value cannot address a number column, as mixed kinds never could', async () => {
    for (const range of [[1, { exclusive: '2026-01-01' }], [1, '2026-01-01']]) {
      const s = fresh();
      const r = await filter(range, s);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.rejection.code).toBe('unaddressable-value');
    }
  });
});

describe('every door that carries a recorded range carries the marker', () => {
  const range = [AT, { exclusive: HI }] as const;
  const kept = idsWhere((p) => p >= AT && p < HI);

  it('replay lands the same value, the same byte and the same rows', async () => {
    const s = fresh();
    await filter(range, s);
    const again = fresh();
    const res = await again.replay(JSON.parse(JSON.stringify(s.log.records)));
    expect(res.ok).toBe(true);
    expect(again.log.records.at(-1)).toMatchObject({ value: range, predicateSQL: s.log.records.at(-1)!.predicateSQL });
    expect(ids(await again.selectedRows())).toEqual(kept);
  });

  it('a saved selection keeps the marker and applies it', async () => {
    const s = fresh();
    await filter(range, s);
    const saved = s.saveSelection('below', { viewId: 'scatter' });
    expect(saved).toMatchObject({ ok: true, saved: { conditions: [{ kind: 'interval', value: range }] } });
    await filter(null, s);
    expect((await s.applySaved('below', cause)).ok).toBe(true);
    expect(s.log.records.at(-1)).toMatchObject({ value: range });
    expect(ids(await s.selectedRows())).toEqual(kept);
  });

  it('a range brought over to another path keeps the marker', async () => {
    const s = fresh();
    const first = await filter([AT, HI], s);
    const source = await filter(range, s);
    if (!first.ok || !source.ok) throw new Error('both ranges land');
    expect(s.newPathAt(first.commit!.id, 'other').ok).toBe(true);
    const result = await s.bringOver(source.commit!.id);
    expect(result).toMatchObject({ ok: true, commit: { kind: 'interval', value: range } });
    expect(ids(await s.selectedRows())).toEqual(kept);
  });

  it('a link carries the marker range to the view it filters', async () => {
    const s = fresh();
    await filter(range, s);
    const scatterKept = await s.viewQuery({ viewId: 'bar', columns: ['id'], limit: 40 });
    expect(scatterKept.ok && ids(scatterKept.rows)).toEqual(kept);
  });
});
