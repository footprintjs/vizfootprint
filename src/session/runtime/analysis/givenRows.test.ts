/**
 * WHAT DOES THE COMMIT OF AN ACT SAY OF ROWS THAT ITS CALL HANDED IN? It is asked after the run (`./givenRows.ts`).
 * `../../givenRows.session.test.ts` asks it for every kind of calculation of the library. Here: code, rows that only look
 * like the table's, a table behind an engine, and a second run that comes to nothing.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { defineAnalysis, type ColumnsOutput, type ScalarOutput } from '../../../analysis/index.js';
import type { DefinedAnalysis } from '../../../analysis/types/definition.js';
import type { Cause } from '../../../cause/index.js';
import { memoryProvider, reject, type DataProvider, type Row } from '../../../data/index.js';
import { buildDashboard, type AnalysisSlot, type BuiltinAnalysisDecl, type DashboardDef } from '../../../def/index.js';
import type { AnalysisAct } from '../../namespaces.js';
import type { AnalysisCommit } from '../../types.js';
import { allCalculations } from '../../../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const own = (): Row[] => [2, 4, 6].map((cases, at) => ({ id: `r${at}`, cases, region: at === 0 ? 'n' : 's' }));
const tens = (): Row[] => own().map((row) => ({ ...row, cases: Number(row['cases']) * 100 }));

const defOf = (analyses: Record<string, AnalysisSlot> = {}, rows = own()): DashboardDef => ({
  data: { data: { rows, key: 'id' } },
  defaultTable: 'data',
  actors: { view: { actor: 'user', label: 'View' } },
  analyses,
});
/** Code that lands one column, `landed`: what `values` answers for the very rows the app handed in. */
const code = (values: (rows: readonly Row[]) => unknown, inputs: readonly string[] = [], table = 'data'): DefinedAnalysis<readonly Row[], ColumnsOutput> =>
  defineAnalysis<readonly Row[], ColumnsOutput>({
    id: 'code',
    kind: 'transform',
    produces: 'columns',
    inputs: inputs.map((column) => ({ column })),
    build: () => flowChart<Record<string, unknown>>('answer', (scope) => scope.$setValue('landed', (scope.$getArgs() as { values: unknown }).values), 'answer').build(),
    toRunInput: (rows) => ({ values: values(rows) }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table, columns: { landed: { type: 'float' } } } }),
  });
/** Code that answers one number and lands nothing. */
const number = (value: (rows: readonly Row[]) => number): DefinedAnalysis<readonly Row[], ScalarOutput> =>
  defineAnalysis<readonly Row[], ScalarOutput>({
    id: 'code',
    kind: 'transform',
    produces: 'scalar',
    inputs: [],
    build: () => flowChart<Record<string, unknown>>('answer', (scope) => scope.$setValue('value', (scope.$getArgs() as { one: unknown }).one), 'answer').build(),
    toRunInput: (rows) => ({ one: value(rows) }),
    readOutput: ({ snapshot }) => ({ ok: true, output: { as: 'scalar', name: 'value', value: snapshot.sharedState['value'] as number } }),
  });
const tenfold = (rows: readonly Row[]): unknown => rows.map((row) => Number(row['cases']) * 10);
const total = (rows: readonly Row[]): number => rows.reduce((sum, row) => sum + Number(row['cases']), 0);
type Word = AnalysisAct['rows'];
const wordOf = ({ commit }: AnalysisCommit): Word => (commit!.value as AnalysisAct).rows;
const ALL = { columns: ['id', 'cases', 'region'] } as const;

describe('code over rows that the app handed in', () => {
  it.each<[string, Row[], Word]>([
    ['the rows of the table', own(), undefined],
    ['those rows turned round, which the library cannot say makes no difference to code', own().reverse(), 'given'],
    ['those rows with a mark of the page', own().map((row) => ({ ...row, picked: true })), 'given'],
    ['those rows without a column', own().map(({ region: _, ...row }) => row), { columns: ['id', 'cases'] }],
    ['those rows with their cells in another order', own().map(({ id, ...row }) => ({ ...row, id })), { columns: ['cases', 'region', 'id'] }],
    ['those rows with the cells of one of them in another order', own().map(({ id, ...row }, at) => (at === 1 ? { ...row, id } : { id, ...row })), 'given'],
    ['those rows without a cell of one of them', own().map(({ region, ...row }, at) => (at === 1 ? row : { ...row, region })), 'given'],
    ['one row less', own().slice(1), 'given'],
    ['other numbers', tens(), 'given'],
    ['the texts of those numbers', own().map((row) => ({ ...row, cases: String(row['cases']) })), 'given'],
  ])('%s', async (_, input, word) => {
    const columns = await buildDashboard(defOf({ code: code(tenfold) }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input, cause });
    // the commit of code also says which columns it lands, because no record says it, and that it lands none
    expect(columns.commit!.value).toEqual({ id: 'code', table: 'data', ...(word === undefined ? {} : { rows: word }), lands: ['landed'] });
    const one = await buildDashboard(defOf({ code: number(total) }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input, cause });
    expect(one.commit!.value).toEqual({ id: 'code', table: 'data', ...(word === undefined ? {} : { rows: word }), lands: [] });
  });

  it('that reads the table says no word, and which columns it lands', async () => {
    const act = await buildDashboard(defOf({ code: code(tenfold) }), { analyses: allCalculations }).createSession().declareAnalysis('code', { cause });
    expect(act.commit!.value).toEqual({ id: 'code', table: 'data', lands: ['landed'] });
  });

  it('gets the very list and rows of the app, and may write on them: they count as they were handed in', async () => {
    const input = own();
    let handed: readonly Row[] = [];
    const writes = (rows: readonly Row[]): unknown => {
      handed = rows;
      return rows.map((row) => ((row as { cases: number }).cases *= 10));
    };
    const act = await buildDashboard(defOf({ code: code(writes) }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input, cause });
    expect(handed).toBe(input);
    expect(input.map((row) => row['cases'])).toEqual([20, 40, 60]);
    expect(wordOf(act)).toBeUndefined();
    // …and rows that only become the table's own while the code runs were not the table's own
    const late = tens();
    const back = (rows: readonly Row[]): unknown => rows.map((row) => ((row as { cases: number }).cases /= 100));
    expect(wordOf(await buildDashboard(defOf({ code: code(back) }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input: late, cause }))).toBe('given');
    expect(late).toEqual(own());
  });

  describe('on a table where another step landed a column', () => {
    const extra = { builtin: 'formula', expression: 'cases + 1', name: 'extra', table: 'data' } as const;
    const withExtra = (by = 1): Row[] => own().map((row) => ({ ...row, extra: Number(row['cases']) + by }));
    it.each<[string, readonly string[], Row[], Word]>([
      ['the app\'s own list does not hold it, and a replay hands over that list', ['cases'], own(), ALL],
      ['…whatever the code says that it reads, as nobody holds it to that', ['extra'], own(), ALL],
      ['rows that do hold it are compared with it', ['cases'], withExtra(), undefined],
      ['…and it may hold other numbers', ['cases'], withExtra(2), 'given'],
    ])('%s', async (_, inputs, input, word) => {
      const session = buildDashboard(defOf({ extra, code: code(tenfold, inputs) }), { analyses: allCalculations }).createSession();
      await session.declareAnalysis('extra', { cause });
      expect(wordOf(await session.declareAnalysis('code', { input, cause }))).toEqual(word);
    });

    it.each<[string, string, Word]>([
      ['a calculation of the library that does not read it gives what the table gives', 'cases * 2', undefined],
      ['…and one that reads it does not', 'extra * 2', ALL],
    ])('%s', async (_, expression, word) => {
      const session = buildDashboard(defOf({ extra, more: { builtin: 'formula', expression, name: 'more', table: 'data' } }), { analyses: allCalculations }).createSession();
      await session.declareAnalysis('extra', { cause });
      expect(wordOf(await session.declareAnalysis('more', { input: own(), cause }))).toEqual(word);
    });
  });

  describe('that are the table\'s own but for more than plain cells', () => {
    const FORMULA = { builtin: 'formula', expression: 'cases * 10', name: 'ten', table: 'data' } as const;
    class Reading {
      constructor(readonly id: unknown, readonly region: unknown, readonly n: number) {}
      get cases(): number { return this.n; }
    }
    const last = (name: string | symbol, cell: PropertyDescriptor): Row[] => own().map((row, at) => (at === 2 ? Object.defineProperty(row, name, cell) : row));
    it.each<[string, Row[]]>([
      ['a row of a class, which computes a cell', own().map(({ id, region, cases }) => new Reading(id, region, cases as number) as unknown as Row)],
      ['a hidden cell', last('picked', { value: true, enumerable: false })],
      ['a symbol', last(Symbol('picked'), { value: true, enumerable: true })],
      ['a list with a field of its own', Object.assign(own(), { picked: 'r1' })],
      ['a cell that throws when it is read', last('region', { get: () => { throw new Error('not today'); }, enumerable: true })],
    ])('%s: code may go by it, and a calculation of the library reads its cells and nothing else', async (_, input) => {
      const open = () => buildDashboard(defOf({ code: code(tenfold), ten: FORMULA }), { analyses: allCalculations }).createSession();
      expect(wordOf(await open().declareAnalysis('code', { input, cause }))).toBe('given');
      expect(wordOf(await open().declareAnalysis('ten', { input, cause }))).toBeUndefined();
    });
  });

  it('a row without a key has no value where its rows were handed in, and one where the table is read: the commit says which', async () => {
    const keyless = (): Row[] => own().map((row, at) => (at === 1 ? { ...row, id: null } : row));
    const open = () => buildDashboard(defOf({ code: code(tenfold), ten: { builtin: 'formula', expression: 'cases * 10', name: 'landed', table: 'data' } }, keyless()), { analyses: allCalculations }).createSession();
    for (const id of ['code', 'ten']) {
      for (const [input, word, values] of [[undefined, undefined, [20, 40, 60]], [keyless(), ALL, [20, null, 60]]] as const) {
        const session = open();
        expect(wordOf(await session.declareAnalysis(id, { ...(input === undefined ? {} : { input }), cause })), id).toEqual(word);
        const read = await session.viewQuery({ table: 'data', columns: ['landed'] });
        expect(read.ok && read.rows.map((row) => row['landed'] ?? null), id).toEqual(values);
      }
    }
  });

  it('rows that cannot be read here are not known to be the table\'s, and the act stands', async () => {
    const { proxy, revoke } = Proxy.revocable<Row>({ id: 'r0', cases: 2, region: 'n' }, {});
    revoke();
    const act = await buildDashboard(defOf({ code: number((rows) => rows.length) }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input: [proxy], cause });
    expect(act.result).toMatchObject({ ok: true, output: { value: 1 } });
    expect(wordOf(act)).toBe('given');
  });

  it('a cell that nobody can compare does not end the act: for code its rows are given, and a calculation of the library goes by its answer', async () => {
    const dated = (on: () => Date): Row[] => own().map((row) => ({ ...row, on: on() }));
    const input = dated(() => new Proxy(new Date(5), {})); // a date behind a proxy says no moment
    const twice: BuiltinAnalysisDecl = { builtin: 'formula', name: 'twice', expression: 'cases * 2', table: 'data' };
    const session = buildDashboard(defOf({ code: number(total), twice }, dated(() => new Date(5))), { analyses: allCalculations }).createSession();
    expect(wordOf(await session.declareAnalysis('code', { input, cause }))).toBe('given');
    expect(wordOf(await session.declareAnalysis('twice', { input, cause }))).toBeUndefined();
  });

  it('handed in for a table that is not here, they are nobody\'s: there is nothing to make the act again over', async () => {
    const act = await buildDashboard(defOf({ code: number(total) }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input: own(), table: 'elsewhere', cause });
    expect(wordOf(act)).toBe('given');
    const lands = code(tenfold, [], 'elsewhere');
    const lost = await buildDashboard(defOf({ code: lands }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input: own(), table: 'elsewhere', cause });
    expect([lost.commit, lost.gap?.detail]).toEqual([undefined, expect.stringContaining('elsewhere')]);
    // a test has its result all the same, and its commit says whose rows they were, and that no column landed
    const test = defineAnalysis({ ...lands.def, kind: 'test', test: { statistic: 'made up', pValue: () => 0.01 } });
    const told = await buildDashboard(defOf({ code: test }), { analyses: allCalculations }).createSession().declareAnalysis('code', { input: own(), table: 'elsewhere', cause });
    expect([told.gap?.detail, told.commit?.value]).toEqual([expect.stringContaining('elsewhere'), expect.objectContaining({ pValue: 0.01, rows: 'given', lands: [] })]);
  });

  it('on a table with no key, rows that may land are the table\'s own', async () => {
    const def: DashboardDef = { ...defOf({ code: code(tenfold) }), data: { data: { rows: own() } } };
    expect(wordOf(await buildDashboard(def, { analyses: allCalculations }).createSession().declareAnalysis('code', { input: own(), cause }))).toBeUndefined();
  });
});

describe('a table behind an engine', () => {
  type Asked = { readonly asked: string[]; readonly session: ReturnType<ReturnType<typeof buildDashboard>['createSession']> };
  /** A dashboard whose rows are behind an engine, and what that engine was asked. `answer` stands before the real answer. */
  function behind(analyses: Record<string, AnalysisSlot>, answer: (mode: string, nth: number) => ReturnType<DataProvider['evaluate']> | undefined = () => undefined): Asked {
    const real = memoryProvider(own(), { tableName: 'data' });
    const asked: string[] = [];
    const provider: DataProvider = {
      ...real,
      engine: 'server',
      evaluate: (table, clause, options) => {
        const mode = options?.mode ?? 'count';
        asked.push(mode);
        return answer(mode, asked.filter((one) => one === mode).length) ?? real.evaluate(table, clause, options);
      },
    };
    return { asked, session: buildDashboard(defOf(analyses), { analyses: allCalculations, providers: { data: provider } }).createSession() };
  }
  const CUT = { builtin: 'aggregate', table: 'data', name: 'per_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] } as const;

  it('is not read for an act that leaves nothing behind: whether these are its rows is not known', async () => {
    const { asked, session } = behind({ code: number(total) });
    expect(wordOf(await session.declareAnalysis('code', { input: own(), cause }))).toBe('given');
    expect(asked).toEqual([]);
  });

  it.each<[string, Row[], readonly string[], Word]>([
    ['read when it holds as many rows as the app handed in', own(), ['count', 'rows'], undefined],
    ['…whatever they say', tens(), ['count', 'rows'], 'given'],
    ['and only counted when it holds another number of rows', own().slice(1), ['count'], 'given'],
  ])('is %s', async (_, input, reads, word) => {
    const { asked, session } = behind({ cut: CUT });
    expect(wordOf(await session.declareAnalysis('cut', { input, cause }))).toBe(word);
    expect(asked).toEqual(reads);
  });

  it.each<[string, (mode: string) => ReturnType<DataProvider['evaluate']> | undefined]>([
    ['refuses to count', (mode) => (mode === 'count' ? Promise.resolve(reject('server', 'evaluate', 'no-backend-connection', 'not today')) : undefined)],
    ['refuses its rows', (mode) => (mode === 'rows' ? Promise.resolve(reject('server', 'evaluate', 'no-backend-connection', 'not today')) : undefined)],
    ['throws', () => { throw new Error('the line is down'); }],
  ])('that %s has not said that these are its rows, and the act stands', async (_, answer) => {
    const { session } = behind({ cut: CUT }, answer);
    const act = await session.declareAnalysis('cut', { input: own(), cause });
    expect(act.commit).toBeDefined();
    expect(wordOf(act)).toBe('given');
  });

  it.each<[string, Row[], Word]>([['its own rows', own(), undefined], ['other rows', tens(), 'given']])('that answers after the run is waited for: %s', async (_, input, word) => {
    const late = (): Promise<undefined> => new Promise((done) => setTimeout(done, 20, undefined));
    const real = memoryProvider(own(), { tableName: 'data' });
    const { asked, session } = behind({ cut: CUT }, (mode) => (mode === 'count' ? late().then(() => real.evaluate('data', [], { mode: 'count' })) : undefined));
    const act = session.declareAnalysis('cut', { input, cause });
    await new Promise((done) => setTimeout(done, 5));
    expect([asked, session.log.records]).toEqual([['count'], []]);
    expect(wordOf(await act)).toBe(word);
  });

  it('is read once for a column: the rows that place the values are the rows to compare with', async () => {
    const { asked, session } = behind({ code: code(tenfold), other: { builtin: 'formula', expression: 'cases * 10', name: 'other', table: 'data' } });
    for (const id of ['code', 'other']) {
      expect(wordOf(await session.declareAnalysis(id, { input: own(), cause }))).toBeUndefined();
      expect(asked.splice(0).filter((mode) => mode === 'rows')).toEqual(['rows']);
    }
  });
});

describe('the second run, over the table\'s rows', () => {
  it('that finds no honest answer there: the table does not give this answer', async () => {
    // the line is declared to need three points, and the table has two
    const def = defOf({ fit: { builtin: 'regression', x: 'cases', y: 'cases', minPoints: 3 } }, own().slice(1));
    const session = buildDashboard(def, { analyses: allCalculations }).createSession();
    const act = await session.declareAnalysis('fit', { input: own(), cause });
    expect(act.result.ok).toBe(true);
    expect(wordOf(act)).toBe('given');
    expect(await buildDashboard(def, { analyses: allCalculations }).createSession().declareAnalysis('fit', { cause })).toMatchObject({ result: { ok: false } });
  });

  /** A formula of `data` that runs over the rows of `beside`, so its values are placed on `data` by key. */
  const beside = (rows: readonly Row[]): DashboardDef => {
    const def = defOf({ ten: { builtin: 'formula', expression: 'cases * 10', name: 'ten', table: 'data' } });
    return { ...def, data: { ...def.data, beside: { rows: [...rows], key: 'id' } } };
  };
  it('whose values cannot be placed: the table does not give this answer', async () => {
    const twice = [...own().slice(1), own()[1]!];
    const act = await buildDashboard(beside(twice), { analyses: allCalculations }).createSession().declareAnalysis('ten', { table: 'beside', input: own(), cause });
    expect(act.commit!.value).toMatchObject({ table: 'beside', landsOn: 'data', rows: 'given' });
  });

  it('whose values lie on the same rows gives the same answer, in whatever order its rows are', async () => {
    const act = await buildDashboard(beside(own().reverse()), { analyses: allCalculations }).createSession().declareAnalysis('ten', { table: 'beside', input: own(), cause });
    expect(act.commit!.value).toMatchObject({ table: 'beside', landsOn: 'data', missing: 0, unplaced: 0 });
    expect(wordOf(act)).toBeUndefined();
  });

  it('that fails: nobody has said that the table gives this answer, and the act stands', async () => {
    const real = memoryProvider(own(), { tableName: 'data' });
    let reads = 0;
    const provider: DataProvider = {
      ...real,
      evaluate: (table, clause, options) => {
        if ((reads += 1) > 1) throw new Error('the second read');
        return real.evaluate(table, clause, options);
      },
    };
    const session = buildDashboard(beside(own().reverse()), { analyses: allCalculations, providers: { data: provider } }).createSession();
    const act = await session.declareAnalysis('ten', { table: 'beside', input: own(), cause });
    expect(act.commit!.value).toMatchObject({ table: 'beside', landsOn: 'data', rows: 'given' });
    expect(reads).toBe(2);
  });

  it('gets copies: the rows of the table can still be written on by their owner', async () => {
    const rows = own();
    const session = buildDashboard(defOf({ ten: { builtin: 'formula', expression: 'cases * 10', name: 'ten', table: 'data' } }, rows), { analyses: allCalculations }).createSession();
    await session.declareAnalysis('ten', { input: own().reverse(), cause });
    expect(rows.some((row) => Object.isFrozen(row))).toBe(false);
  });

  describe('is held against the act\'s own answer, value by value', () => {
    const MOMENT = 1_700_000_000_000;
    const moments = (by: number): Row[] => own().map((row, at) => ({ ...row, cases: MOMENT + at + by }));
    const thirds = (by = 0): Row[] => own().map((row, at) => ({ ...row, cases: (at + 1) / 3 + by }));
    const named = (names: readonly unknown[]): Row[] => own().map((row, at) => ({ ...row, region: names[at] }));
    const days = (by: number): Row[] => named([0, 0, 1].map((at) => new Date(MOMENT + at + by)));
    const TEN = { builtin: 'formula', expression: 'cases + 0', name: 'ten', table: 'data' } as const;
    const PER = { builtin: 'groupBy', by: 'region', measure: 'cases' } as const;
    const CUT = { builtin: 'aggregate', table: 'data', name: 'per_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] } as const;

    it.each<[string, BuiltinAnalysisDecl, readonly Row[], readonly Row[], Word]>([
      ['a moment in time', TEN, moments(0), moments(0), undefined],
      ['…and the next one, which differs in its thirteenth digit', TEN, moments(0), moments(1), 'given'],
      ['a number that is another in its fourteenth digit, as a sum in another order is', TEN, thirds(), thirds(1e-14), undefined],
      ['…and in its fifth', TEN, thirds(), thirds(1e-5), 'given'],
      ['a name that is a number', CUT, named([1, 1, 2]), named([1, 1, 2]), undefined],
      ['…and the text of that number', CUT, named([1, 1, 2]), named(['1', '1', '2']), 'given'],
      ['…which are one name to a calculation that writes its names as text', PER, named([1, 1, 2]), named(['1', '1', '2']), undefined],
      ['a date', CUT, days(0), days(0), undefined],
      ['…and the next moment, which is one day to a summary', CUT, days(0), days(1), undefined],
      ['…and the text of that date', CUT, days(0), days(0).map((row) => ({ ...row, region: (row['region'] as Date).toISOString() })), 'given'],
    ])('%s', async (_, record, table, handed, word) => {
      const act = await buildDashboard(defOf({ act: record }), { analyses: allCalculations, providers: { data: memoryProvider([...table], { tableName: 'data' }) } }).createSession().declareAnalysis('act', { input: [...handed].reverse(), cause });
      expect([act.result.ok, act.gap]).toEqual([true, undefined]);
      expect(wordOf(act)).toBe(word);
    });
  });

  describe('over a table whose column comes from the one beside it', () => {
    /** A dashboard that brings `cell` over from the zones, and its stops as an app hands them in: turned round, or all of them in one zone. */
    function bringing([north, south]: readonly [unknown, unknown]) {
      const stops = own().map((row) => ({ id: row['id'], zone: row['region'] }));
      const def: DashboardDef = {
        ...defOf({ over: { builtin: 'bringOver', table: 'data', from: 'zones', columns: ['cell'] } }, stops),
        relations: [{ from: { table: 'data', column: 'zone' }, to: { table: 'zones', column: 'zone' } }],
      };
      // a definition cannot hold every one of these cells, so the rows come from the app's own provider
      const zones = [{ zone: 'n', cell: north }, { zone: 's', cell: south }];
      const open = () => buildDashboard({ ...def, data: { ...def.data, zones: { rows: [{ zone: 'n', cell: 0 }], key: 'zone' } } }, { analyses: allCalculations, providers: { zones: memoryProvider(zones, { tableName: 'zones' }) } }).createSession();
      const turned = (zone?: string): Row[] => stops.map((row) => ({ ...row, ...(zone === undefined ? {} : { zone }) })).reverse();
      return async (zone?: string): Promise<Word> => wordOf(await open().declareAnalysis('over', { input: turned(zone), cause }));
    }

    it.each<[string, readonly [unknown, unknown]]>([
      ['a bigint', [7n, 8n]],
      ['a number that is none', [Number.NaN, 2]],
      ['a date and the next moment', [new Date(5), new Date(6)]],
      ['a date and its text', [new Date(5), new Date(5).toISOString()]],
      ['a date and its number', [new Date(5), 5]],
      ['a bigint and its number', [7n, 7]],
      ['a bigint and its text', [7n, '7']],
      ['a number and its text', [7, '7']],
      ['no value and the word for it', [null, 'null']],
      ['two lists', [[1, { a: 1 }], [1, { a: 2 }]]],
    ])('tells two cells apart: %s', async (_, cells) => {
      const word = bringing(cells);
      expect([await word(), await word('n'), await word('s')]).toEqual([undefined, 'given', 'given']);
    });

    it.each<[string, readonly [unknown, unknown]]>([
      ['a set', [new Set([1]), new Set([2])]],
      ['a map in a list', [[new Map([['a', 1]])], [new Map([['a', 2]])]]],
    ])('cannot say of a cell that does not show what it holds that two are the same: %s', async (_, cells) => {
      const word = bringing(cells);
      expect([await word(), await word('n')]).toEqual(['given', 'given']);
    });
  });
});
