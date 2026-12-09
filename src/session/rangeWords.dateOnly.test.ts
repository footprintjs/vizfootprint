/**
 * A DATE-ONLY END SAYS ITS MOMENT WHERE ITS BARE DAY WOULD MISLEAD — the four
 * forms of a range with one date-only end, on a column that holds times of
 * day and on a column that holds days alone, in memory and on a real DuckDB.
 *
 * A date alone is compared as ONE moment, 00:00 UTC of its day (`../data/rangeEnd.ts`).
 * Read as a day, "up to 2026-01-05" takes the whole of the 5th and "after
 * 2026-01-05" starts on the 6th; the engines keep the first moment of the 5th
 * and nothing after it, and every moment after that first one. Those two forms
 * say the moment. "at least 2026-01-05" and "before 2026-01-05" keep exactly
 * what a reader of the day expects, and say the day.
 *
 * THE ORACLE is written here and reads nothing under test: each cell's
 * milliseconds since 1970 (`Date.UTC`), compared with the end's as a MOMENT,
 * and compared with the end's day as a WHOLE DAY (what the bare words would be
 * read as). Where the two readings keep different rows the words must carry
 * the moment; where they keep the same rows the bare day is true.
 *
 * THE COLUMN IS NOT ASKED. On the column of days alone the two readings agree
 * on all four forms, so the short words would be true there. The words are
 * made from the range and no owner of them knows what a column holds, so the
 * moment is said on both columns: longer on a column of days, and never wrong.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildDashboard } from '../agent/index.js';
import { clauseMatcher, executablePredicateSQL } from '../data/predicate.js';
import { duckdbConnection } from '../data/duckdbConnection.js';
import type { SqlConnection } from '../data/sqlConnection.js';
import type { IntervalClause } from '../data/types.js';
import type { FilterRange } from './types.js';
import { commitWords, rangeWords } from './index.js';

const DAY_MS = 86_400_000;
/** The end every form holds: a date alone. */
const END = '2026-01-05';
const END_MS = Date.UTC(2026, 0, 5);

/** Each row's cell on the column with times of day (`at`) and on the column of days alone (`day`), with its true moment. */
const ROWS = [
  { id: 'a', at: '2026-01-04T23:00:00Z', atMs: Date.UTC(2026, 0, 4, 23), day: '2026-01-04', dayMs: Date.UTC(2026, 0, 4) },
  { id: 'b', at: '2026-01-05T00:00:00Z', atMs: Date.UTC(2026, 0, 5), day: '2026-01-05', dayMs: Date.UTC(2026, 0, 5) },
  { id: 'c', at: '2026-01-05T10:00:00Z', atMs: Date.UTC(2026, 0, 5, 10), day: '2026-01-05', dayMs: Date.UTC(2026, 0, 5) },
  { id: 'd', at: '2026-01-06T00:00:00Z', atMs: Date.UTC(2026, 0, 6), day: '2026-01-06', dayMs: Date.UTC(2026, 0, 6) },
  { id: 'e', at: '2026-01-06T09:30:00Z', atMs: Date.UTC(2026, 0, 6, 9, 30), day: '2026-01-07', dayMs: Date.UTC(2026, 0, 7) },
] as const;

interface Form {
  readonly name: string;
  readonly range: readonly [unknown, unknown];
  readonly words: string;
  /** The words before this change, for the record. */
  readonly before: string;
  /** Is this cell's moment inside, the end read as the one moment it is? */
  readonly asMoment: (ms: number) => boolean;
  /** Is this cell's moment inside, the end read as its whole day? */
  readonly asWholeDay: (ms: number) => boolean;
}

const FORMS: readonly Form[] = [
  { name: 'a kept high end', range: [null, END], words: 'up to 2026-01-05 00:00 UTC', before: 'up to 2026-01-05', asMoment: (ms) => ms <= END_MS, asWholeDay: (ms) => ms < END_MS + DAY_MS },
  { name: 'a low end left out', range: [{ exclusive: END }, null], words: 'after 2026-01-05 00:00 UTC', before: 'after 2026-01-05', asMoment: (ms) => ms > END_MS, asWholeDay: (ms) => ms >= END_MS + DAY_MS },
  { name: 'a kept low end', range: [END, null], words: 'at least 2026-01-05', before: 'at least 2026-01-05', asMoment: (ms) => ms >= END_MS, asWholeDay: (ms) => ms >= END_MS },
  { name: 'a high end left out', range: [null, { exclusive: END }], words: 'before 2026-01-05', before: 'before 2026-01-05', asMoment: (ms) => ms < END_MS, asWholeDay: (ms) => ms < END_MS },
];

const COLUMNS = [
  { field: 'at', holds: 'times of day', ms: (row: (typeof ROWS)[number]) => row.atMs },
  { field: 'day', holds: 'days alone', ms: (row: (typeof ROWS)[number]) => row.dayMs },
] as const;

const keptBy = (test: (ms: number) => boolean, ms: (row: (typeof ROWS)[number]) => number): string[] => ROWS.filter((row) => test(ms(row))).map((row) => row.id);

const create = () =>
  buildDashboard({
    meta: { title: 'date-only ends' },
    data: { t: { key: 'id', rows: ROWS.map(({ id, at, day }) => ({ id, at, day })), columns: { id: { role: 'identifier' as const }, at: { type: 'date' as const, role: 'dimension' as const }, day: { type: 'date' as const, role: 'dimension' as const } } } },
    actors: { view: { actor: 'user' as const } },
    defaultTable: 't',
  }).createSession();

describe('the oracle says where a bare day would mislead', () => {
  it('on the column with times of day, the day read whole keeps other rows on exactly the two forms that say the moment', () => {
    const differs = FORMS.filter((form) => JSON.stringify(keptBy(form.asMoment, COLUMNS[0].ms)) !== JSON.stringify(keptBy(form.asWholeDay, COLUMNS[0].ms)));
    expect(differs.map((form) => form.name)).toEqual(['a kept high end', 'a low end left out']);
    // "up to the 5th" read whole takes 10:00 on the 5th; the range leaves it out
    expect(keptBy(FORMS[0]!.asWholeDay, COLUMNS[0].ms)).toEqual(['a', 'b', 'c']);
    expect(keptBy(FORMS[0]!.asMoment, COLUMNS[0].ms)).toEqual(['a', 'b']);
    // "after the 5th" read whole starts on the 6th; the range keeps 10:00 on the 5th
    expect(keptBy(FORMS[1]!.asWholeDay, COLUMNS[0].ms)).toEqual(['d', 'e']);
    expect(keptBy(FORMS[1]!.asMoment, COLUMNS[0].ms)).toEqual(['c', 'd', 'e']);
  });

  it('on the column of days alone the two readings keep the same rows on all four forms', () => {
    for (const form of FORMS) expect(keptBy(form.asWholeDay, COLUMNS[1].ms), form.name).toEqual(keptBy(form.asMoment, COLUMNS[1].ms));
  });
});

describe.each(FORMS)('$name: $range', (form) => {
  it(`reads "${form.words}"`, () => {
    expect(rangeWords(form.range, String)).toBe(form.words);
    // the moment is added to the words it had; nothing else in them moves
    expect(form.words === form.before || form.words === `${form.before} 00:00 UTC`).toBe(true);
    expect(form.words.endsWith('00:00 UTC')).toBe(JSON.stringify(keptBy(form.asMoment, COLUMNS[0].ms)) !== JSON.stringify(keptBy(form.asWholeDay, COLUMNS[0].ms)));
  });

  it.each(COLUMNS)('on the column of $holds, a session lands it, says it, and keeps the rows inside the moment', async (column) => {
    const session = create();
    const result = await session.dispatch({ verb: 'filter', viewId: 'view', field: column.field, range: form.range as unknown as FilterRange, cause: { requestedBy: 'user', computedBy: 'user' } });
    expect(result.ok).toBe(true);
    // the same words on both columns: the words are made from the range, not from what the column holds
    expect(commitWords(session.log.records[0]!)).toBe(`${column.field} = ${form.words}`);
    expect((await session.selectedRows()).map((row) => String(row['id'])).sort()).toEqual(keptBy(form.asMoment, column.ms));
    const test = clauseMatcher({ kind: 'interval', field: column.field, value: form.range as IntervalClause['value'] });
    expect(ROWS.filter((row) => test(row)).map((row) => row.id)).toEqual(keptBy(form.asMoment, column.ms));
  });
});

describe('a real DuckDB keeps the same rows, the column as text and as its own type', () => {
  let connection: SqlConnection;
  beforeAll(async () => {
    connection = await duckdbConnection({ host: 'node' })();
  });
  afterAll(async () => {
    await connection.close?.();
  });

  const clock = (iso: string): string => iso.replace('T', ' ').replace('Z', '');
  const TABLES = [
    { name: 'text', at: (iso: string) => `'${iso}'`, day: (iso: string) => `'${iso}'`, types: ['VARCHAR', 'VARCHAR'] },
    { name: 'its own type', at: (iso: string) => `CAST('${clock(iso)}' AS TIMESTAMP)`, day: (iso: string) => `CAST('${iso}' AS DATE)`, types: ['TIMESTAMP', 'DATE'] },
  ] as const;

  it.each(TABLES)('the columns are held as $name', async (table) => {
    const values = ROWS.map((row) => `('${row.id}', ${table.at(row.at)}, ${table.day(row.day)})`).join(', ');
    const got = await connection.query(`SELECT DISTINCT typeof("at") AS a, typeof("day") AS d FROM (VALUES ${values}) t(id, "at", "day")`);
    expect(got.map((row) => [row['a'], row['d']])).toEqual([table.types]);
  });

  const CASES = TABLES.flatMap((table) => COLUMNS.flatMap((column) => FORMS.map((form) => ({ table, column, form, name: `${table.name}, ${column.holds}, ${form.name}` }))));

  it('every table, column and form is asked', () => {
    expect(CASES).toHaveLength(2 * 2 * 4);
  });

  it.each(CASES)('$name', async ({ table, column, form }) => {
    const values = ROWS.map((row) => `('${row.id}', ${table.at(row.at)}, ${table.day(row.day)})`).join(', ');
    const where = executablePredicateSQL({ kind: 'interval', field: column.field, value: form.range as IntervalClause['value'] });
    const got = await connection.query(`SELECT id FROM (VALUES ${values}) t(id, "at", "day") WHERE ${where}`);
    expect(got.map((row) => String(row['id'])).sort()).toEqual(keptBy(form.asMoment, column.ms));
  });
});
