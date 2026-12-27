/**
 * EVERY REFUSAL OF AN AGGREGATE, asked of a rollup over the same table: with
 * rows, without rows, and without rows but with its columns declared. The
 * sentence is always the aggregate's own, read off the act and never written
 * here a second time. A table without rows shows no columns, so there a column
 * name can be judged only where the definition declares it, and a type nowhere.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, type DashboardDef } from '../def/index.js';
import { allCalculations } from '../calculations/index.js';

const LOANS = [
  { loan: 1, book: 'atlas', days: 3, day: new Date('2026-03-02'), late: true, note: null },
  { loan: 2, book: 'novel', days: 5, day: new Date('2026-03-03'), late: false, note: null },
];
const DECLARED = { loan: { type: 'number' }, book: { type: 'string' }, days: { type: 'number' }, day: { type: 'date' }, late: {}, note: {} } as const;

const TABLES = {
  'with rows': { rows: LOANS },
  'without rows': { rows: [] },
  'without rows, its columns declared': { rows: [], columns: DECLARED },
} as const;
type World = keyof typeof TABLES;

const library = (loans: object, analyses: object): DashboardDef =>
  ({
    meta: { title: 'a library' },
    data: { books: { rows: [{ id: 'atlas' }, { id: 'novel' }], key: 'id' }, loans },
    relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
    actors: { desk: { actor: 'user', label: 'The desk' } },
    defaultTable: 'books',
    analyses,
  }) as DashboardDef;

/** What the act says, or `lands`: a refusal by the record's own door and one by the session are read the same way. */
async function answerOf(loans: object, act: 'aggregate' | 'rollup', record: object): Promise<string> {
  const onto = act === 'aggregate' ? { table: 'loans', name: 'summed', groupBy: [] } : { table: 'books', from: 'loans' };
  try {
    const session = buildDashboard(library(loans, { asked: { builtin: act, ops: 1, ...onto, ...record } }), { analyses: allCalculations }).createSession();
    const out = await session.declareAnalysis('asked', { table: onto.table });
    return out.gap === undefined ? 'lands' : out.gap.detail;
  } catch (error) {
    return (error as Error).message;
  }
}

const col = (name: string) => ({ col: name });
const op = (name: string, ...args: unknown[]) => ({ op: name, args });
const measured = (expr: unknown) => ({ measures: [{ as: 'n', expr }] });
const COUNTED = { as: 'n', expr: op('count', col('loan')) };
const kept = (where: unknown) => ({ measures: [COUNTED], where });
const nested = (depth: number): object => (depth === 0 ? { lit: 1 } : op('abs', nested(depth - 1)));

/** What is wrong whatever the table holds. */
const OF_THE_RECORD: Record<string, object> = {
  'an op that does not exist': measured(op('nosuch', col('days'))),
  'an op that does not exist, in the filter': kept(op('nosuch', col('late'))),
  'an op inside a reducer that does not exist': measured(op('sum', op('nosuch', col('days')))),
  'a reserved op': measured(op('rank', col('days'))),
  'no argument': measured(op('sum')),
  'too many arguments': measured(op('sum', col('days'), col('loan'))),
  'too few arguments, in the filter': kept(op('eq', col('days'))),
  'arguments that are no list': measured({ op: 'sum', args: 'days' }),
  'a reducer inside a reducer': measured(op('sum', op('sum', col('days')))),
  'no reducer at all': measured(col('days')),
  'a constant': measured({ lit: 1 }),
  'a column read beside a reducer': measured(op('add', op('sum', col('days')), col('loan'))),
  'a reducer in the filter': kept(op('gt', op('sum', col('days')), { lit: 1 })),
  'a filter that is no question': kept(op('add', col('days'), { lit: 1 })),
  'a filter that is an absence': kept({ lit: null }),
  'a constant of the wrong type': measured(op('sum', { lit: 'three' })),
  'nothing but absences': measured(op('max', { lit: null })),
  'an order nothing has': measured(op('max', { lit: true })),
  'two constants of two types': kept(op('eq', { lit: 1 }, { lit: 'one' })),
  'a word that is no unit': measured(op('min', op('dateTrunc', { lit: 'fortnight' }, col('day')))),
  'a calendar left out': measured(op('min', op('week', col('day')))),
  'a tree too deep': measured(op('sum', nested(40))),
  'a node that is none': measured(op('sum', 'days')),
  'a node with two forms': measured(op('sum', { col: 'days', lit: 1 })),
  'a node with a stray key': measured({ ...op('sum', col('days')), over: 'all' }),
  'a named parameter': measured(op('sum', { param: 'days' })),
  'one name twice': { measures: [COUNTED, COUNTED] },
  'a measure without a name': { measures: [{ ...COUNTED, as: '' }] },
  'no measure': { measures: [] },
  'ops this build does not know': { measures: [COUNTED], ops: 2 },
};

/** What is wrong with a NAME: it can be judged only where the columns are known. */
const OF_A_NAME: Record<string, object> = {
  'a column that is not there': measured(op('sum', col('pages'))),
  'a column that is not there, deep in a tree': measured(op('div', op('sum', col('days')), op('count', col('pages')))),
  'a column that is not there, in the filter': kept(op('eq', col('pages'), { lit: 1 })),
};

/** What is wrong with a column's TYPE, which only rows can show. */
const OF_A_TYPE: Record<string, object> = {
  'a sum of text': measured(op('sum', col('book'))),
  'an extreme of true and false': measured(op('max', col('late'))),
  'a filter that is no question, a bare column': kept(col('days')),
  'a column against a constant of another type': kept(op('eq', col('book'), { lit: 1 })),
  'two columns of two types': measured(op('max', op('coalesce', col('days'), col('book')))),
  'a column whose type nobody can say': measured(op('count', col('note'))),
};

const rows = (records: Record<string, object>) => Object.entries(records).map(([what, record]) => ({ what, record }));
const inItsWords = (said: string): string => said.replace(/\baggregate\b/g, 'rollup');
/** The aggregate's own sentence, asked where it can see every column. */
const expected = async (record: object): Promise<string> => {
  const said = await answerOf(TABLES['with rows'], 'aggregate', record);
  expect(said).not.toBe('lands');
  return inItsWords(said);
};
const rolled = async (world: World, record: object): Promise<string> => inItsWords(await answerOf(TABLES[world], 'rollup', record));

describe.each(Object.keys(TABLES) as World[])('a rollup over a table %s', (world) => {
  it.each(rows(OF_THE_RECORD))('refuses $what as an aggregate does', async ({ record }) => {
    expect(await rolled(world, record)).toBe(await expected(record));
  });

  it.each(rows(OF_A_NAME))(world === 'without rows' ? 'cannot judge $what, and lands' : 'refuses $what as an aggregate does', async ({ record }) => {
    expect(await rolled(world, record)).toBe(world === 'without rows' ? 'lands' : await expected(record));
  });

  it.each(rows(OF_A_TYPE))(world === 'with rows' ? 'refuses $what as an aggregate does' : 'cannot judge $what, and lands', async ({ record }) => {
    expect(await rolled(world, record)).toBe(world === 'with rows' ? await expected(record) : 'lands');
  });

  it('lands a sound record', async () => {
    const each = op('div', op('sum', col('days')), op('count', op('if', col('late'), col('loan'), { lit: null })));
    expect(await rolled(world, { measures: [COUNTED, { as: 'each', expr: each }, { as: 'last', expr: op('max', op('coalesce', { lit: null }, col('day'))) }], where: op('and', op('gt', col('days'), { lit: 0 }), col('late')) })).toBe('lands');
  });
});

it('reads no type off a declaration: a column declared a date holds text here, and is compared as text with rows and without', async () => {
  const columns = { ...DECLARED, day: { type: 'date' } } as const;
  const onMonday = kept(op('eq', col('day'), { lit: 'monday' }));
  for (const rows of [[{ ...LOANS[0], day: 'monday' }], []]) expect(await answerOf({ rows, columns }, 'rollup', onMonday)).toBe('lands');
});

it('knows a column an earlier act landed on a table without rows, beside the declared ones and never instead of them', async () => {
  const landed = async (loans: object, column: string) => {
    const asked = { builtin: 'rollup', table: 'books', from: 'loans', ...measured(op('sum', col(column))) };
    const session = buildDashboard(library(loans, { later: { builtin: 'derive', name: 'later', table: 'loans', column: { ops: 1, kind: 'row', expr: { lit: 7 } } }, asked }), { analyses: allCalculations }).createSession();
    expect((await session.declareAnalysis('later', { table: 'loans' })).gap).toBeUndefined();
    return (await session.declareAnalysis('asked')).gap?.detail;
  };
  expect(await landed({ rows: [], columns: DECLARED }, 'later')).toBeUndefined();
  expect(await landed({ rows: [], columns: DECLARED }, 'pages')).toBe('measure "n": this column reads "pages", which table "loans" does not have — it has loan, book, days, day, late, note, later');
  expect(await landed({ rows: [] }, 'days')).toBeUndefined();
});
