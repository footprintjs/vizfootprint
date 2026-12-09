/**
 * A `TIMESTAMP_NS` CELL IS KEPT OR LEFT OUT AGAINST ITS TRUE MOMENT — on a
 * real DuckDB, one nanosecond each side of an end.
 *
 * A range end is a whole number of microseconds; a `TIMESTAMP_NS` cell holds
 * nanoseconds. Counted in microseconds the cell lost its last three digits,
 * toward 1970, and landed on the wrong side of an end it stood within a
 * microsecond of. `./predicate.ts` · `momentRangeSQL` compares that column
 * type in nanoseconds.
 *
 * THE ORACLE is integer arithmetic on nanoseconds, written here: a cell is
 * inside when its own count of nanoseconds lies inside the ends' counts, by
 * each end's own comparison. It reads no SQL and calls nothing under test.
 *
 * THE MEMORY ENGINE holds no such cell. Its moments are a documented ISO
 * string (six fraction digits at most: a microsecond) or a `Date` (a
 * millisecond); text with more digits is not a moment and is kept by no
 * range. So the two engines are compared on every value both can hold: the
 * cells that are whole microseconds.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { clauseMatcher, executablePredicateSQL } from './predicate.js';
import { duckdbConnection } from './duckdbConnection.js';
import type { SqlConnection } from './sqlConnection.js';
import type { IntervalClause } from './types.js';

const pad = (n: bigint | number, width: number): string => String(n).padStart(width, '0');
const floorDiv = (a: bigint, b: bigint): bigint => (a % b === 0n || a >= 0n ? a / b : a / b - 1n);
const SECOND = 1_000_000_000n;

/** Nanoseconds since 1970 as the clock text DuckDB reads: `YYYY-MM-DD HH:MM:SS.fffffffff`. */
function clockText(nanos: bigint, digits: 6 | 9 = 9): string {
  const seconds = floorDiv(nanos, SECOND);
  const below = nanos - seconds * SECOND;
  const text = new Date(Number(seconds) * 1000).toISOString().slice(0, 19).replace('T', ' ');
  return `${text}.${pad(below, 9).slice(0, digits)}`;
}

/** The three ends the cells stand around, in nanoseconds: before 1970, at it, and after it. Each is a whole microsecond. */
const PIVOTS: readonly { readonly name: string; readonly nanos: bigint }[] = [
  { name: 'before 1970', nanos: BigInt(Date.UTC(1965, 2, 4, 5, 6, 7)) * 1_000_000n + 123_456_000n },
  { name: 'at 1970', nanos: 0n },
  { name: 'after 1970', nanos: BigInt(Date.UTC(2020, 0, 5, 10, 0, 0)) * 1_000_000n + 123_456_000n },
];

/** A pivot as an end is spelled: ISO text to the microsecond, in UTC. */
const spelled = (nanos: bigint): string => `${clockText(nanos, 6).replace(' ', 'T')}Z`;

interface Cell {
  readonly id: string;
  readonly nanos: bigint;
}

/** Every pivot with the cell one nanosecond before it, the cell at it and the cell one nanosecond after it. */
const CELLS: readonly Cell[] = PIVOTS.flatMap((pivot, p) => [
  { id: `p${p}-1ns`, nanos: pivot.nanos - 1n },
  { id: `p${p}`, nanos: pivot.nanos },
  { id: `p${p}+1ns`, nanos: pivot.nanos + 1n },
]);

type End = { readonly nanos: bigint; readonly exclusive: boolean } | null;

/** 0001-01-01T00:00:00Z in nanoseconds. `Date.UTC(1, …)` reads the year 1 as 1901, so the year is set by itself. */
function yearOne(): bigint {
  const date = new Date(0);
  date.setUTCFullYear(1, 0, 1);
  return BigInt(date.getTime()) * 1_000_000n;
}

/** The oracle: integer comparison of nanoseconds, one per present end. */
function inside(cell: bigint, lo: End, hi: End): boolean {
  const above = lo === null || (lo.exclusive ? cell > lo.nanos : cell >= lo.nanos);
  const below = hi === null || (hi.exclusive ? cell < hi.nanos : cell <= hi.nanos);
  return above && below;
}

const asRangeEnd = (end: End): unknown => (end === null ? null : end.exclusive ? { exclusive: spelled(end.nanos) } : spelled(end.nanos));
const clauseOf = (lo: End, hi: End): IntervalClause => ({ kind: 'interval', field: 'when', value: [asRangeEnd(lo), asRangeEnd(hi)] as IntervalClause['value'] });

/** Every range over the pivots: one end alone (kept or left out, low or high), and every ordered pair with each end kept or left out. */
function everyRange(): readonly { readonly lo: End; readonly hi: End; readonly name: string }[] {
  const ends: Exclude<End, null>[] = PIVOTS.flatMap((p) => [{ nanos: p.nanos, exclusive: false }, { nanos: p.nanos, exclusive: true }]);
  const said = (end: End): string => (end === null ? 'null' : `${end.exclusive ? 'excl ' : ''}${spelled(end.nanos)}`);
  const one = ends.flatMap((end) => [{ lo: end, hi: null }, { lo: null, hi: end }]);
  const two = ends.flatMap((lo) => ends.filter((hi) => hi.nanos >= lo.nanos).map((hi) => ({ lo, hi })));
  return [...one, ...two].map((range) => ({ ...range, name: `[${said(range.lo)}, ${said(range.hi)}]` }));
}

describe('a TIMESTAMP_NS column against a range of moments, on a real DuckDB', () => {
  let connection: SqlConnection;
  const ask = async (cells: readonly Cell[], type: string, clause: IntervalClause): Promise<string[]> => {
    const values = cells.map((c) => `('${c.id}', CAST('${clockText(c.nanos)}' AS ${type}))`).join(', ');
    const got = await connection.query(`SELECT id FROM (VALUES ${values}) t(id, "when") WHERE ${executablePredicateSQL(clause)}`);
    return got.map((r) => String(r['id'])).sort();
  };
  beforeAll(async () => {
    connection = await duckdbConnection({ host: 'node' })();
  });
  afterAll(async () => {
    await connection.close?.();
  });

  it('the engine holds the nanoseconds the cells were written with', async () => {
    const values = CELLS.map((c) => `('${c.id}', CAST('${clockText(c.nanos)}' AS TIMESTAMP_NS))`).join(', ');
    const got = await connection.query(`SELECT id, CAST(epoch_ns("when") AS VARCHAR) AS nanos, typeof("when") AS type FROM (VALUES ${values}) t(id, "when")`);
    expect(got.map((r) => [r['id'], r['nanos'], r['type']])).toEqual(CELLS.map((c) => [c.id, String(c.nanos), 'TIMESTAMP_NS']));
  });

  it('equal ends at 1970-01-01 keep the one cell at that moment, not the cells 1 ns before and after it', async () => {
    const at1970 = CELLS.filter((c) => c.id.startsWith('p1'));
    expect(await ask(at1970, 'TIMESTAMP_NS', { kind: 'interval', field: 'when', value: ['1970-01-01', '1970-01-01'] })).toEqual(['p1']);
  });

  it('"before 1970-01-01" keeps the cell 1 ns before 1970 and no other', async () => {
    const at1970 = CELLS.filter((c) => c.id.startsWith('p1'));
    expect(await ask(at1970, 'TIMESTAMP_NS', { kind: 'interval', field: 'when', value: [null, { exclusive: '1970-01-01' }] })).toEqual(['p1-1ns']);
  });

  const RANGES = everyRange();

  it('the ranges reach every form: each end kept and left out, low and high, alone and in a pair, before, at and after 1970', () => {
    expect(RANGES).toHaveLength(12 + 24);
    for (const pivot of PIVOTS) {
      for (const exclusive of [false, true]) {
        expect(RANGES.some((r) => r.hi === null && r.lo?.nanos === pivot.nanos && r.lo.exclusive === exclusive)).toBe(true);
        expect(RANGES.some((r) => r.lo === null && r.hi?.nanos === pivot.nanos && r.hi.exclusive === exclusive)).toBe(true);
      }
    }
    // the oracle tells the three cells of a pivot apart for every one-ended range, so a rounded comparison cannot pass
    for (const r of RANGES.filter((range) => range.lo === null || range.hi === null)) {
      const kept = CELLS.filter((c) => inside(c.nanos, r.lo, r.hi)).length;
      expect(kept % 3).not.toBe(0);
    }
  });

  it.each(RANGES)('$name keeps exactly the cells whose nanoseconds lie inside', async ({ lo, hi }) => {
    const expected = CELLS.filter((c) => inside(c.nanos, lo, hi)).map((c) => c.id).sort();
    expect(await ask(CELLS, 'TIMESTAMP_NS', clauseOf(lo, hi))).toEqual(expected);
  });

  it.each(RANGES)('$name: memory and DuckDB keep the same cells of every value both can hold (whole microseconds)', async ({ lo, hi }) => {
    const whole = CELLS.filter((c) => c.nanos % 1000n === 0n);
    expect(whole.map((c) => c.id)).toEqual(['p0', 'p1', 'p2']);
    const clause = clauseOf(lo, hi);
    const expected = whole.filter((c) => inside(c.nanos, lo, hi)).map((c) => c.id).sort();
    const test = clauseMatcher(clause);
    // memory: the same moments as ISO text to the microsecond
    expect(whole.filter((c) => test({ when: spelled(c.nanos) })).map((c) => c.id).sort()).toEqual(expected);
    expect(await ask(whole, 'TIMESTAMP_NS', clause)).toEqual(expected);
    // and the same moments in a microsecond column: one answer at both precisions
    expect(await ask(whole, 'TIMESTAMP', clause)).toEqual(expected);
  });

  it('memory keeps no text with digits below a microsecond: it is not a moment this library reads', () => {
    const test = clauseMatcher({ kind: 'interval', field: 'when', value: [null, '2030-01-01'] });
    expect(test({ when: '2020-01-05T10:00:00.123456Z' })).toBe(true);
    expect(test({ when: '2020-01-05T10:00:00.123456001Z' })).toBe(false);
  });

  it('a NULL cell is kept by no range, and an end outside what nanoseconds hold is still compared exactly', async () => {
    const values = `('null', CAST(NULL AS TIMESTAMP_NS)), ${CELLS.map((c) => `('${c.id}', CAST('${clockText(c.nanos)}' AS TIMESTAMP_NS))`).join(', ')}`;
    const ids = async (range: unknown): Promise<string[]> => {
      const clause = { kind: 'interval', field: 'when', value: range } as IntervalClause;
      return (await connection.query(`SELECT id FROM (VALUES ${values}) t(id, "when") WHERE ${executablePredicateSQL(clause)}`)).map((r) => String(r['id'])).sort();
    };
    const every = CELLS.map((c) => c.id).sort();
    // year 9999 and year 0001 are past 64 bits of nanoseconds: the literal is a wider integer
    expect(await ids([null, '9999-12-31T23:59:59.999999Z'])).toEqual(every);
    expect(await ids(['0001-01-01', null])).toEqual(every);
    expect(await ids(['9999-12-31', null])).toEqual([]);
    expect(await ids([null, { exclusive: '0001-01-01' }])).toEqual([]);
  });

  it('a microsecond column holding years nanoseconds cannot hold is filtered without an error', async () => {
    await connection.query(`CREATE OR REPLACE TABLE far AS SELECT * FROM (VALUES ('y9999', TIMESTAMP '9999-12-31 23:59:59'), ('y0001', TIMESTAMP '0001-01-02 00:00:00'), ('y2020', TIMESTAMP '2020-01-01 00:00:00')) v(id, "when")`);
    const clause: IntervalClause = { kind: 'interval', field: 'when', value: ['1970-01-01', null] };
    const got = await connection.query(`SELECT id FROM far WHERE ${executablePredicateSQL(clause)}`);
    expect(got.map((r) => String(r['id'])).sort()).toEqual(['y2020', 'y9999']);
    // the cast the nanosecond arm holds does fail on such a cell when it runs, which is why the column's type picks the arm
    await expect(connection.query('SELECT TRY_CAST("when" AS TIMESTAMP_NS) FROM far')).rejects.toThrow(/Timestamp\(NS\)/);
  });

  // AN INFINITE CELL IS NO MOMENT. DuckDB holds `infinity` and `-infinity` in a TIMESTAMP_NS as the two ends of
  // its 64 bits, and `epoch_ns` hands those numbers back, so compared as numbers they stood inside every range
  // open on their side. A TIMESTAMP column never kept them (`epoch_us` answers NULL). One rule for both types.
  describe('an infinite cell is kept by no range, in a TIMESTAMP_NS column as in a TIMESTAMP column', () => {
    /** The largest moment each type holds that is not infinity, and the cells around it; `nanos` is the oracle's, `null` for an infinite cell. */
    const LARGEST_NS = 9223372036854775806n;
    const COLUMNS = [
      { type: 'TIMESTAMP_NS', largest: { text: '2262-04-11 23:47:16.854775806', nanos: LARGEST_NS } },
      // the same instant as a microsecond holds it: its last three digits are not there to hold
      { type: 'TIMESTAMP', largest: { text: '2262-04-11 23:47:16.854775', nanos: (LARGEST_NS / 1000n) * 1000n } },
    ] as const;
    const cellsOf = (column: (typeof COLUMNS)[number]): readonly { readonly id: string; readonly text: string; readonly nanos: bigint | null }[] => [
      { id: 'minus-infinity', text: '-infinity', nanos: null },
      { id: 'low', text: '1677-09-22 00:00:00', nanos: BigInt(Date.UTC(1677, 8, 22)) * 1_000_000n },
      { id: 'middle', text: '2000-01-01 00:00:00', nanos: BigInt(Date.UTC(2000, 0, 1)) * 1_000_000n },
      { id: 'largest', text: column.largest.text, nanos: column.largest.nanos },
      { id: 'infinity', text: 'infinity', nanos: null },
    ];
    /** The ranges the infinite cells stood inside, one that ends below every cell, and one whose low end the largest cell is 806 ns above. */
    const RANGES_OPEN: readonly { readonly range: readonly [unknown, unknown]; readonly lo: End; readonly hi: End }[] = [
      { range: ['0001-01-01', null], lo: { nanos: yearOne(), exclusive: false }, hi: null },
      { range: [null, '9999-12-31'], lo: null, hi: { nanos: BigInt(Date.UTC(9999, 11, 31)) * 1_000_000n, exclusive: false } },
      { range: [null, '1677-09-22'], lo: null, hi: { nanos: BigInt(Date.UTC(1677, 8, 22)) * 1_000_000n, exclusive: false } },
      { range: ['2262-04-12', null], lo: { nanos: BigInt(Date.UTC(2262, 3, 12)) * 1_000_000n, exclusive: false }, hi: null },
      { range: [{ exclusive: '2262-04-11T23:47:16.854775Z' }, null], lo: { nanos: (LARGEST_NS / 1000n) * 1000n, exclusive: true }, hi: null },
    ];
    const CASES = COLUMNS.flatMap((column) => RANGES_OPEN.map((r) => ({ ...r, column, name: `${column.type} ${JSON.stringify(r.range)}` })));

    it.each(COLUMNS)('a $type column holds the five cells, the two infinite ones as infinity', async (column) => {
      const cells = cellsOf(column);
      const values = cells.map((c) => `('${c.id}', CAST('${c.text}' AS ${column.type}))`).join(', ');
      const got = await connection.query(`SELECT id, isinf("when") AS inf, typeof("when") AS type FROM (VALUES ${values}) t(id, "when")`);
      expect(got.map((r) => [r['id'], r['inf'], r['type']])).toEqual(cells.map((c) => [c.id, c.nanos === null, column.type]));
    });

    it('epoch_ns of an infinite TIMESTAMP_NS cell is a number, which is why the cell is asked isfinite first', async () => {
      const got = await connection.query(`SELECT CAST(epoch_ns(CAST('infinity' AS TIMESTAMP_NS)) AS VARCHAR) AS hi, CAST(epoch_ns(CAST('-infinity' AS TIMESTAMP_NS)) AS VARCHAR) AS lo, epoch_us(CAST('infinity' AS TIMESTAMP)) IS NULL AS micro`);
      expect(got.map((r) => [r['hi'], r['lo'], r['micro']])).toEqual([['9223372036854775807', '-9223372036854775807', true]]);
    });

    it.each(CASES)('$name keeps the cells whose moment lies inside, and neither infinite cell', async ({ column, range, lo, hi }) => {
      const cells = cellsOf(column);
      const values = cells.map((c) => `('${c.id}', CAST('${c.text}' AS ${column.type}))`).join(', ');
      const clause = { kind: 'interval', field: 'when', value: range } as IntervalClause;
      const got = (await connection.query(`SELECT id FROM (VALUES ${values}) t(id, "when") WHERE ${executablePredicateSQL(clause)}`)).map((r) => String(r['id'])).sort();
      const expected = cells.filter((c) => c.nanos !== null && inside(c.nanos, lo, hi)).map((c) => c.id).sort();
      expect(got).toEqual(expected);
      expect(got).not.toContain('infinity');
      expect(got).not.toContain('minus-infinity');
    });

    it('the two column types keep the same cells on every range where their cells are the same moments', () => {
      // only the last range tells the largest cells apart: 806 ns above its low end in nanoseconds, on it in microseconds
      const kept = (column: (typeof COLUMNS)[number], r: (typeof RANGES_OPEN)[number]) => cellsOf(column).filter((c) => c.nanos !== null && inside(c.nanos, r.lo, r.hi)).map((c) => c.id);
      expect(RANGES_OPEN.slice(0, 4).map((r) => kept(COLUMNS[0], r))).toEqual(RANGES_OPEN.slice(0, 4).map((r) => kept(COLUMNS[1], r)));
      expect(RANGES_OPEN.slice(0, 4).map((r) => kept(COLUMNS[0], r))).toEqual([['low', 'middle', 'largest'], ['low', 'middle', 'largest'], ['low'], []]);
      expect(kept(COLUMNS[0], RANGES_OPEN[4]!)).toEqual(['largest']);
      expect(kept(COLUMNS[1], RANGES_OPEN[4]!)).toEqual([]);
    });

    it.each(['DATE', 'TIMESTAMP_S', 'TIMESTAMP_MS', 'TIMESTAMP WITH TIME ZONE'])('a %s column keeps neither infinite cell either', async (type) => {
      const values = `('minus-infinity', CAST('-infinity' AS ${type})), ('middle', CAST('2000-01-01' AS ${type})), ('infinity', CAST('infinity' AS ${type}))`;
      for (const range of [['0001-01-01', null], [null, '9999-12-31']]) {
        const clause: IntervalClause = { kind: 'interval', field: 'when', value: range as unknown as IntervalClause['value'] };
        const got = await connection.query(`SELECT id FROM (VALUES ${values}) t(id, "when") WHERE ${executablePredicateSQL(clause)}`);
        expect(got.map((r) => String(r['id']))).toEqual(['middle']);
      }
    });
  });
});
