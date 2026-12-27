/**
 * THE ROLLUP, from the inside: what it lands, what it counted, and what each
 * of its two judges refuses. The session's half is `../../../session/rollupAct.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { DataRow } from '../../index.js';
import type { ColumnInfo, NamedColumn, Row } from '../../../data/index.js';
import type { Expr, Measure } from '../../../derive/types.js';
import { rollupAnalysis, type RollupOptions } from './analysis.js';

const col = (name: string): Expr => ({ col: name });
const count = (name: string): Expr => ({ op: 'count', args: [col(name)] });
const sum = (name: string): Expr => ({ op: 'sum', args: [col(name)] });

/** A library: who took which book, and for how long. */
const BOOKS = [{ id: 'atlas' }, { id: 'novel' }, { id: 'poems' }] as unknown as DataRow[];
const LOANS: readonly Row[] = [
  { book: 'atlas', back: 'novel', day: 'mon', days: 3, state: 'kept' },
  { book: 'atlas', back: 'atlas', day: 'tue', days: 5, state: 'kept' },
  { book: 'novel', back: null, day: 'tue', days: null, state: 'lost' },
  { book: 'missing', back: 'atlas', day: 'wed', days: 9, state: 'kept' },
];
const LOAN_COLUMNS: readonly ColumnInfo[] = [
  { name: 'book', type: 'string' },
  { name: 'back', type: 'string' },
  { name: 'day', type: 'string' },
  { name: 'days', type: 'number' },
  { name: 'state', type: 'string' },
];
const BOOK = { column: 'book', key: 'id' };
const BACK = { column: 'back', key: 'id' };
const LENT: Measure = { as: 'lent', expr: count('day') };

const declared = (over: Partial<RollupOptions> = {}): RollupOptions => ({ table: 'books', from: 'loans', measures: [LENT], joins: [BOOK], ...over });
const here = (over: Partial<RollupOptions> = {}) => rollupAnalysis(declared(over)).def.judgeTable!('books', [{ name: 'id', type: 'string' }]);
const there = (over: Partial<RollupOptions> = {}, columns: readonly NamedColumn[] = LOAN_COLUMNS) => rollupAnalysis(declared(over)).def.judgeRelated!('loans', columns);

async function landed(over: Partial<RollupOptions> = {}, books = BOOKS, loans = LOANS) {
  const run = await rollupAnalysis(declared(over)).run(books, { related: { loans } });
  if (!run.result.ok) throw new Error(run.result.reason);
  const { columns, tied } = run.result.output;
  const state = run.snapshot!.sharedState as Record<string, unknown>;
  return { values: Object.fromEntries(Object.keys(columns).map((name) => [name, state[name]])), columns, tied, state };
}

describe('the module a rollup record builds', () => {
  it('names itself, reads the other table, and writes columns onto its own', () => {
    const { id, def } = rollupAnalysis(declared());
    expect(id).toBe('rollup:books:loans');
    expect(rollupAnalysis(declared({ id: 'mine' })).id).toBe('mine');
    expect(def).toMatchObject({ produces: 'columns', reads: ['loans'], refusalTaxonomy: 'derive', inputs: [{ column: 'id', role: 'identifier' }] });
  });
});

describe('what lands on each row', () => {
  it('counts the rows tied to it, 0 where none is, and says how many it could tie to nothing', async () => {
    const { values, tied, state } = await landed();
    expect(values).toEqual({ lent: [2, 1, 0] });
    expect(tied).toEqual({ total: 4, counted: 3, skipped: 1 });
    // the counters are in the run's own committed state too, as `bringOver`'s are
    expect(Object.values(state)).toContainEqual(tied);
  });

  it('holds nothing where a sum, a mean or an extreme has nothing to say', async () => {
    const measures = (['sum', 'mean', 'min', 'max', 'countDistinct'] as const).map((op): Measure => ({ as: op, expr: { op, args: [col('days')] } }));
    expect((await landed({ measures })).values).toEqual({ sum: [8, null, null], mean: [4, null, null], min: [3, null, null], max: [5, null, null], countDistinct: [2, 0, 0] });
  });

  it('puts the arithmetic of a whole tree over the tied rows', async () => {
    const each: Measure = { as: 'each', expr: { op: 'div', args: [sum('days'), count('day')] } };
    expect((await landed({ measures: [each] })).values).toEqual({ each: [4, null, null] });
  });

  it('follows the relation `by` names, and calls the columns what the measures are called', async () => {
    const measures = [LENT, { as: 'days', expr: sum('days') }];
    expect(await landed({ joins: [BOOK, BACK], by: 'book', measures })).toMatchObject({ values: { lent: [2, 1, 0], days: [8, null, null] }, tied: { total: 4, counted: 3, skipped: 1 } });
    expect(await landed({ joins: [BOOK, BACK], by: 'back', measures })).toMatchObject({ values: { lent: [2, 1, 0], days: [14, 3, null] }, tied: { total: 4, counted: 3, skipped: 1 } });
    expect((await landed({ by: 'book' })).values).toEqual((await landed()).values);
  });

  it('counts only the rows `where` keeps, in the columns and in the counters', async () => {
    const { values, tied } = await landed({ where: { op: 'eq', args: [col('state'), { lit: 'kept' }] } });
    expect(values).toEqual({ lent: [2, 0, 0] });
    expect(tied).toEqual({ total: 3, counted: 2, skipped: 1 });
  });

  it('keeps the other table\'s absence law: a row it does not vouch for is tied to nothing', async () => {
    const absence = { field: 'state', states: ['kept', 'lost', 'unknown'], present: 'kept' };
    const { values, tied } = await landed({ absence });
    expect(values).toEqual({ lent: [2, 0, 0] });
    expect(tied).toEqual({ total: 4, counted: 2, skipped: 2 });
  });

  it('keeps a silence that speaks for one column only: out of the measure, and out of what `where` is asked', async () => {
    const absence = { field: 'state', states: ['kept', 'lost', 'unknown'], present: 'kept', governs: ['days', 'day'] };
    const loans = [{ book: 'atlas', day: 'mon', days: 3, state: 'kept' }, { book: 'atlas', day: 'mon', days: 5, state: 'lost' }];
    const days: Measure = { as: 'days', expr: sum('days') };
    expect(await landed({ absence, measures: [days] }, BOOKS, loans)).toMatchObject({ values: { days: [3, null, null] }, tied: { total: 2, counted: 2, skipped: 0 } });
    const where: Expr = { op: 'eq', args: [col('day'), { lit: 'mon' }] };
    expect(await landed({ absence, where }, BOOKS, loans)).toMatchObject({ values: { lent: [1, 0, 0] }, tied: { total: 1, counted: 1, skipped: 0 } });
  });

  it('answers a table with no rows on either side', async () => {
    expect((await landed({}, BOOKS, [])).values).toEqual({ lent: [0, 0, 0] });
    expect(await landed({}, [])).toMatchObject({ values: { lent: [] }, tied: { total: 4, counted: 0, skipped: 4 } });
  });

  it('types its columns by what the judge computed, and by nothing on a replay, which does not judge', async () => {
    const mod = rollupAnalysis(declared({ measures: [LENT, { as: 'last', expr: { op: 'max', args: [col('day')] } }] }));
    const typesOf = async () => {
      const { result } = await mod.run(BOOKS, { related: { loans: LOANS } });
      return result.ok ? result.output.columns : result.reason;
    };
    expect(await typesOf()).toEqual({ lent: { type: 'unknown' }, last: { type: 'unknown' } });
    expect(mod.def.judgeRelated!('loans', LOAN_COLUMNS)).toEqual([]);
    expect(await typesOf()).toEqual({ lent: { type: 'float' }, last: { type: 'string' } });
    // judged again over a table without rows: a count is a number whatever it counts, and the other waits on its column
    expect(mod.def.judgeRelated!('loans', [])).toEqual([]);
    expect(await typesOf()).toEqual({ lent: { type: 'float' }, last: { type: 'unknown' } });
  });

  it('refuses a key it cannot join by, in the run', async () => {
    await expect(landed({}, [...BOOKS, { id: 'atlas' }] as unknown as DataRow[])).rejects.toThrow('analysis "rollup:books:loans" rolls "loans" up onto "books", but its key "id" is not unique');
  });
});

describe('the judge of the table it writes', () => {
  it('accepts a sound record', () => {
    expect(here()).toEqual([]);
    expect(here({ ops: 1 })).toEqual([]);
  });

  it('refuses another table, an op vocabulary it does not know, and a missing key', () => {
    expect(rollupAnalysis(declared()).def.judgeTable!('loans', LOAN_COLUMNS)).toEqual(['analysis "rollup:books:loans" writes onto table "books", but this act reads table "loans" — declare it on "books"']);
    expect(here({ ops: 2 })).toEqual(['this rollup is written against ops 2, and this build knows ops 1']);
    expect(rollupAnalysis(declared()).def.judgeTable!('books', [{ name: 'title', type: 'string' }])).toEqual(['analysis "rollup:books:loans" follows column "id", which table "books" does not have — the columns are title']);
  });

  it('refuses a record no relation backs, also when nobody asked the judge first', async () => {
    const problem = 'analysis "rollup:books:loans" rolls "loans" up onto "books", but no declared relation points from "loans" at "books" — declare the relation first';
    expect(here({ joins: undefined })).toEqual([problem]);
    await expect(landed({ joins: [] })).rejects.toThrow(problem);
  });

  it('refuses to choose between two relations, and a column none points from, listing what `by` may name', async () => {
    const lead = 'analysis "rollup:books:loans" rolls "loans" up onto "books"';
    const which = `${lead}, and 2 declared relations point there; say which one to follow with by, one of "book", "back"`;
    expect(here({ joins: [BOOK, BACK] })).toEqual([which]);
    await expect(landed({ joins: [BOOK, BACK] })).rejects.toThrow(which);
    expect(here({ joins: [BOOK, BACK], by: 'day' })).toEqual([`${lead} by "day", but no declared relation points there from that column; by may be one of "book", "back"`]);
    expect(here({ by: 'day' })).toEqual([`${lead} by "day", but no declared relation points there from that column; by may be "book"`]);
    expect(here({ joins: [], by: 'day' })).toEqual([`${lead}, but no declared relation points from "loans" at "books" — declare the relation first`]);
    expect(here({ joins: [BOOK, BACK], by: 'back' })).toEqual([]);
  });
});

describe('the judge of the table it reads', () => {
  const has = 'it has book, back, day, days, state';

  it('accepts a sound record, and a table that shows no columns because it holds no rows', () => {
    expect(there()).toEqual([]);
    expect(there({}, [])).toEqual([]);
    expect(there({ absence: { field: 'note', states: ['present', 'unknown'] } }, [])).toEqual([]);
  });

  it('judges a name by a column told without a type, and what the measures say with no relation settled', () => {
    expect(there({ measures: [{ as: 'n', expr: sum('book') }] }, [{ name: 'book' }])).toEqual([]);
    expect(there({}, [{ name: 'book' }])).toEqual(['measure "lent": this column reads "day", which table "loans" does not have — it has book']);
    expect(there({ joins: [], measures: [{ as: 'n', expr: sum('pages') }] })).toEqual([`measure "n": this column reads "pages", which table "loans" does not have — ${has}`]);
  });

  it('refuses a pointing column that is not there', () => {
    expect(there({ joins: [{ column: 'title', key: 'id' }] })).toEqual(['analysis "rollup:books:loans" follows column "title", which table "loans" does not have — the columns are book, back, day, days, state']);
  });

  it('refuses a measure in the words an aggregate refuses it', () => {
    expect(there({ measures: [] })).toEqual(['a rollup lands one column per measure, and this one declares none']);
    expect(there({ measures: [LENT, LENT] })).toEqual(['two measures are called "lent", and table "books" can only hold one column of that name']);
    expect(there({ measures: [{ as: 'n', expr: sum('pages') }] })).toEqual([`measure "n": this column reads "pages", which table "loans" does not have — ${has}`]);
    expect(there({ measures: [{ as: 'n', expr: col('days') }] })[0]).toMatch(/^measure "n": /);
  });

  it('refuses a `where` that is no question about a row, and an absence column that is not there', () => {
    expect(there({ where: { op: 'eq', args: [col('pages'), { lit: 1 }] } })[0]).toContain('"pages"');
    expect(there({ where: sum('days') })).toHaveLength(1);
    expect(there({ absence: { field: 'state', states: ['present', 'unknown'] } })).toEqual([]);
    expect(there({ absence: { field: 'note', states: ['present', 'unknown'] } })[0]).toMatch(/^this rollup .*"note"/);
  });
});
