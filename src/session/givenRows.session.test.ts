/**
 * ROWS THAT THE APP HANDED IN are on no log. Where the table gives another answer, the act's commit says `rows: 'given'`
 * (`runtime/analysis/givenRows.ts`), and opening a saved session says which columns and tables are not here, rather than
 * showing the numbers of the table's rows under that name.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { defineAnalysis, type ColumnsOutput } from '../analysis/index.js';
import type { Cause } from '../cause/index.js';
import type { Row } from '../data/index.js';
import { buildDashboard, type BuiltinAnalysisDecl, type DashboardDef } from '../def/index.js';
import type { CommitRecord } from '../log/index.js';
import type { AnalysisCommit } from './types.js';
import { allCalculations } from '../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const DATA: Record<string, readonly Row[]> = {
  data: [['a', 2, 5, 'n'], ['b', 4, 8, 'n'], ['c', 6, 4, 's'], ['d', 8, 13, 's']].map(([id, cases, ytd, region]) => ({ id, cases, ytd, region })),
  nodes: ['p', 'q', 'r', 't'].map((id, at) => ({ id, size: at + 1 })),
  edges: [['e1', 'p', 'q', 5], ['e2', 'q', 'r', 3], ['e3', 'p', 'r', 1]].map(([id, source, target, weight]) => ({ id, source, target, weight })),
};
const schema = { source: { id: 'seed:data', version: 'basis1' }, table: 'data', grain: 'one row', columns: [{ name: 'id', type: 'string', role: 'identifier', meaning: 'which' }, { name: 'cases', type: 'number', role: 'measure', meaning: 'the count' }] } as const;

/** One of each kind of calculation, and the table it runs over. */
const KINDS: Record<BuiltinAnalysisDecl['builtin'], readonly [table: string, record: BuiltinAnalysisDecl]> = {
  groupBy: ['data', { builtin: 'groupBy', by: 'region', measure: 'cases' }],
  correlation: ['data', { builtin: 'correlation', x: 'cases', y: 'ytd' }],
  regression: ['data', { builtin: 'regression', x: 'cases', y: 'ytd', minPoints: 2 }],
  clustering: ['data', { builtin: 'clustering', column: 'cases', k: 2, table: 'data' }],
  formula: ['data', { builtin: 'formula', expression: 'cases * 10', name: 'tenfold', table: 'data' }],
  derive: ['data', { builtin: 'derive', name: 'twice', table: 'data', column: { ops: 1, kind: 'row', expr: { op: 'mul', args: [{ col: 'cases' }, { lit: 2 }] } } }],
  rank: ['data', { builtin: 'rank', schema, plan: { kind: 'rank', version: 1, ops: 1, source: schema.source, selectionRef: 'selection:current', keys: ['id'], metric: 'cases', direction: 'desc', limit: 2, missing: 'exclude', ties: 'keys-ascending' }, operationId: 'op:rank', resultRef: 'result:rank' }],
  aggregate: ['data', { builtin: 'aggregate', table: 'data', name: 'per_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] }],
  keyedColumn: ['data', { builtin: 'keyedColumn', table: 'data', name: 'score', values: [['a', 0.5], ['b', 1]] }],
  layout: ['nodes', { builtin: 'layout', algo: 'layered', table: 'nodes', edges: 'edges' }],
  bringOver: ['edges', { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['size'] }],
  rollup: ['nodes', { builtin: 'rollup', table: 'nodes', from: 'edges', by: 'source', measures: [{ as: 'pull', expr: { op: 'sum', args: [{ col: 'weight' }] } }] }],
};
const defOf = (extra: Partial<DashboardDef> = {}): DashboardDef => ({
  data: Object.fromEntries(Object.entries(DATA).map(([table, rows]) => [table, { rows, key: 'id' }])),
  defaultTable: 'data',
  actors: { view: { actor: 'user', label: 'View' } },
  relations: [{ from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } }],
  analyses: Object.fromEntries(Object.entries(KINDS).map(([kind, [, record]]) => [kind, record])),
  ...extra,
});
const open = (extra: Partial<DashboardDef> = {}) => buildDashboard(defOf(extra), { analyses: allCalculations }).createSession();
type Session = ReturnType<typeof open>;

/** A value as text, a number to twelve digits: rows in another order can give a sum another last digit. */
const text = (value: unknown): string => JSON.stringify(value, (_, held: unknown) => (typeof held === 'number' ? held.toPrecision(12) : held));
/** Every row of every table, as a reader sees it now. The rows of a table that an act cut are in no order that means something. */
async function everything(session: Session): Promise<Record<string, readonly string[]>> {
  const tables = await Promise.all(session.tablesAt().map(async (table) => {
    const read = await session.viewQuery({ table, limit: 50 });
    const rows = read.ok ? read.rows.map(text) : [read.rejected];
    return [table, table in DATA ? rows : rows.sort()] as const;
  }));
  return Object.fromEntries(tables);
}
const own = (table: string): Row[] => DATA[table]!.map((row) => ({ ...row }));
/** What an app may hand in for a table, by the numbers and names in its rows. */
const WAYS: Record<string, (table: string) => Row[]> = {
  'its own rows': own,
  'its own rows turned round': (table) => own(table).reverse(),
  'its own rows with a mark of the page': (table) => own(table).map((row) => ({ ...row, picked: true })),
  'its rows with other numbers': (table) => own(table).map((row) => ({ ...row, ...('cases' in row ? { cases: Number(row['cases']) * 100 } : {}), ...('source' in row ? { source: 't' } : {}) })),
  'one row less': (table) => own(table).slice(1),
  'one row more': (table) => [...own(table), { ...own(table)[0]!, id: 'z' }],
  'other keys': (table) => own(table).map((row) => ({ ...row, id: `${String(row['id'])}2` })),
};
const saved = (session: Session): string => JSON.stringify(session.log.records);
/** The same log, had its commits said nothing of their rows: what every version before said. */
const silent = (session: Session): string => JSON.stringify(session.log.records.map((one: CommitRecord) => {
  const { rows: _, ...value } = one.value as Record<string, unknown>;
  return { ...one, value };
}));

describe('an act over rows that the app handed in', () => {
  const cases = Object.keys(KINDS).flatMap((kind) => Object.keys(WAYS).map((way) => [kind, way] as const));

  it.each(cases)('of the kind %s, over %s: the word stands exactly where the table gives another answer', async (kind, way) => {
    const [table] = KINDS[kind as keyof typeof KINDS];
    const session = open();
    const act = await session.declareAnalysis(kind, { table, input: WAYS[way]!(table), cause });
    if (act.commit === undefined) return; // refused before it landed, in words that other tests hold
    const word = (act.commit.value as { rows?: unknown }).rows;
    const shown = await everything(session);

    const again = open();
    const opened = await again.replay(saved(session));
    expect(opened).toMatchObject({ ok: true, filed: 0 });
    const gone = opened.ok ? (opened.notMade ?? []).flatMap(({ names }) => names) : [];
    // what is here is what was shown, and nothing is missing but what it says
    const left = Object.entries(shown).filter(([name]) => !gone.some((one) => one.kind === 'table' && one.name === name)).map(([name, rows]) => {
      const missing = gone.filter((one) => one.table === name).map((one) => one.name);
      return [name, rows.map((row) => text(Object.fromEntries(Object.entries(JSON.parse(row) as Row).filter(([column]) => !missing.includes(column)))))];
    });
    expect(await everything(again)).toEqual(Object.fromEntries(left));

    // and the word is right: a log without it gives another answer exactly where it stands
    const before = open();
    await before.replay(silent(session));
    const lands = act.materialized !== undefined || kind === 'aggregate';
    const same = lands ? text(await everything(before)) === text(shown) : text(answerOf(await open().declareAnalysis(kind, { table, cause }))) === text(answerOf(act));
    expect(word).toBe(same ? undefined : 'given');
    expect(gone.length > 0).toBe(lands && !same);
  });
});

describe('two acts that start together, over the rows of the table', () => {
  // One of them lands and the other is told that the history moved. Which one is a question of how long each one reads, so
  // no read may take a step more or less than it did: the numbers are those of 11.6.0.
  const acts = [KINDS.formula[1], KINDS.aggregate[1], KINDS.groupBy[1]];
  it.each<[string, string, readonly string[]]>([
    ['read there', 'read there', ['111', '212', '111']],
    ['read there', 'handed in', ['122', '222', '122']],
    ['handed in', 'read there', ['111', '111', '111']],
    ['handed in', 'handed in', ['122', '112', '111']],
  ])('%s and %s: the same one lands as ever', async (one, two, lands) => {
    const input = (whose: string) => (whose === 'handed in' ? { input: own('data') } : {});
    const landed = (first: BuiltinAnalysisDecl, second: BuiltinAnalysisDecl): Promise<string> => {
      const session = open();
      return Promise.all([[first, one], [second, two]].map(([def, whose], at) => session.declareAnalysis(`act${at}`, { def: def as BuiltinAnalysisDecl, table: 'data', ...input(whose as string), cause })))
        .then((both) => both.flatMap(({ commit }, at) => (commit === undefined ? [] : [`${at + 1}`])).join(''));
    };
    expect(await Promise.all(acts.map(async (first) => (await Promise.all(acts.map((second) => landed(first, second)))).join('')))).toEqual(lands);
  });
});

describe('the same calculation on two branches', () => {
  /** Runs the formula from the first commit on, and answers with the commit it landed. */
  async function ranFrom(session: Session, first: string, input?: readonly Row[]): Promise<string> {
    session.seek(first);
    return (await session.declareAnalysis('formula', { table: 'data', cause, ...(input === undefined ? {} : { input }) })).commit!.id;
  }

  it('is a change where the app handed in the rows of both: nobody can say that they were the same', async () => {
    const session = open();
    const first = (await session.declareAnalysis('correlation', { table: 'data', cause })).commit!.id;
    const other = WAYS['its rows with other numbers']!('data');
    const [read, its, one, two] = [await ranFrom(session, first), await ranFrom(session, first, own('data')), await ranFrom(session, first, other), await ranFrom(session, first, other.slice(1))];
    const changed = async (a: string, b: string) => {
      const diff = await session.compare(a, b);
      return diff.ok && diff.changed.map(({ key }) => key);
    };
    expect(await changed(read, its)).toEqual([]); // the table's own rows, handed in: the same calculation
    expect(await changed(read, one)).toEqual(['analysis:formula']);
    expect(await changed(one, two)).toEqual(['analysis:formula']);
    expect(await changed(one, one)).toEqual([]);
  });
});

describe('a table that was cut from the rows of its table in another order', () => {
  // The one thing that no commit says. Its values are the same, so the cut is made again; only code that goes by the
  // order of its rows, like this running total, can tell. The guide says so (`README.md`, "When a commit says").
  const soFar = defineAnalysis<readonly Row[], ColumnsOutput>({
    id: 'soFar',
    kind: 'transform',
    produces: 'columns',
    inputs: [{ column: 'total' }],
    build: () => flowChart<{ sofar: readonly number[] }>('add up', (scope) => {
      let sum = 0;
      scope.$setValue('sofar', scope.$getArgs<{ totals: readonly number[] }>().totals.map((total) => (sum += total)));
    }, 'add-up').build(),
    toRunInput: (rows) => ({ totals: rows.map((row) => row['total']) }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table: 'per_region', columns: { sofar: { type: 'float' } } } }),
  });

  it('comes back in the order of the table, with the same values', async () => {
    const analyses = { ...defOf().analyses, soFar };
    const [session, again] = [open({ analyses }), open({ analyses })];
    await session.declareAnalysis('aggregate', { table: 'data', input: own('data').reverse(), cause });
    await session.declareAnalysis('soFar', { table: 'per_region', cause });
    const opened = await again.replay(saved(session));
    expect(opened).toMatchObject({ ok: true, filed: 0 });
    expect('notMade' in opened).toBe(false);

    const rows = async (one: Session) => { const read = await one.viewQuery({ table: 'per_region' }); return read.ok ? read.rows : []; };
    expect(await rows(session)).toEqual([{ region: 's', total: 14, sofar: 14 }, { region: 'n', total: 6, sofar: 20 }]);
    expect(await rows(again)).toEqual([{ region: 'n', total: 6, sofar: 6 }, { region: 's', total: 14, sofar: 20 }]);
  });
});

/** What an act that lands nothing answered. The rows of a table are in no order that means something. */
function answerOf({ result }: AnalysisCommit): unknown {
  if (!result.ok) return result;
  return result.output.as === 'table' ? result.output.rows.map(text).sort() : result.output;
}
