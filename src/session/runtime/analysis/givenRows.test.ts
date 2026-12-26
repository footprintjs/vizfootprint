/**
 * DOES THE TABLE GIVE THIS ANSWER TOO? An act over rows that its call handed in asks that after its run (`./givenRows.ts`).
 * `../../givenRows.session.test.ts` asks it for every kind of calculation of the library. Here: code, a table behind an
 * engine, and a second run that comes to nothing.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { defineAnalysis, type AnalysisModule, type ColumnsOutput, type ScalarOutput } from '../../../analysis/index.js';
import type { Cause } from '../../../cause/index.js';
import { memoryProvider, reject, type DataProvider, type Row } from '../../../data/index.js';
import { buildDashboard, type AnalysisSlot, type DashboardDef } from '../../../def/index.js';
import type { AnalysisCommit } from '../../types.js';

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
const code = (values: (rows: readonly Row[]) => unknown, inputs: readonly string[] = [], table = 'data'): AnalysisModule<readonly Row[], ColumnsOutput> =>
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
const number = (value: (rows: readonly Row[]) => number): AnalysisModule<readonly Row[], ScalarOutput> =>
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
const wordOf = ({ commit }: AnalysisCommit): unknown => (commit!.value as { rows?: unknown }).rows;

describe('code over rows that the app handed in', () => {
  it.each<[string, Row[], 'given' | undefined]>([
    ['the rows of the table', own(), undefined],
    ['those rows turned round, which the library cannot say makes no difference to code', own().reverse(), 'given'],
    ['those rows with a mark of the page', own().map((row) => ({ ...row, picked: true })), 'given'],
    ['those rows without a column', own().map(({ region: _, ...row }) => row), 'given'],
    ['one row less', own().slice(1), 'given'],
    ['other numbers', tens(), 'given'],
  ])('%s', async (_, input, word) => {
    const columns = await buildDashboard(defOf({ code: code(tenfold) })).createSession().declareAnalysis('code', { input, cause });
    // the commit of code also says which columns it lands, because no record says it
    expect(columns.commit!.value).toEqual({ id: 'code', table: 'data', ...(word === undefined ? {} : { rows: word }), lands: ['landed'] });
    const one = await buildDashboard(defOf({ code: number(total) })).createSession().declareAnalysis('code', { input, cause });
    expect(one.commit!.value).toEqual({ id: 'code', table: 'data', ...(word === undefined ? {} : { rows: word }) });
  });

  it('that reads the table says no word, and which columns it lands', async () => {
    const act = await buildDashboard(defOf({ code: code(tenfold) })).createSession().declareAnalysis('code', { cause });
    expect(act.commit!.value).toEqual({ id: 'code', table: 'data', lands: ['landed'] });
  });

  it('gets the very list and rows of the app, and may write on them: they count as they were handed in', async () => {
    const input = own();
    let handed: readonly Row[] = [];
    const writes = (rows: readonly Row[]): unknown => {
      handed = rows;
      return rows.map((row) => ((row as { cases: number }).cases *= 10));
    };
    const act = await buildDashboard(defOf({ code: code(writes) })).createSession().declareAnalysis('code', { input, cause });
    expect(handed).toBe(input);
    expect(input.map((row) => row['cases'])).toEqual([20, 40, 60]);
    expect(wordOf(act)).toBeUndefined();
    // …and rows that only become the table's own while the code runs were not the table's own
    const late = tens();
    const back = (rows: readonly Row[]): unknown => rows.map((row) => ((row as { cases: number }).cases /= 100));
    expect(wordOf(await buildDashboard(defOf({ code: code(back) })).createSession().declareAnalysis('code', { input: late, cause }))).toBe('given');
    expect(late).toEqual(own());
  });

  describe('on a table where another step landed a column', () => {
    const extra = { builtin: 'formula', expression: 'cases + 1', name: 'extra', table: 'data' } as const;
    const withExtra = (by = 1): Row[] => own().map((row) => ({ ...row, extra: Number(row['cases']) + by }));
    it.each<[string, readonly string[], Row[], 'given' | undefined]>([
      ['the app\'s own list does not hold it, and need not', ['cases'], own(), undefined],
      ['…but does where the code says that it reads it', ['extra'], own(), 'given'],
      ['rows that do hold it are compared with it', ['cases'], withExtra(), undefined],
      ['…and it may hold other numbers', ['cases'], withExtra(2), 'given'],
    ])('%s', async (_, inputs, input, word) => {
      const session = buildDashboard(defOf({ extra, code: code(tenfold, inputs) })).createSession();
      await session.declareAnalysis('extra', { cause });
      expect(wordOf(await session.declareAnalysis('code', { input, cause }))).toBe(word);
    });
  });

  it('rows that cannot be read here are not known to be the table\'s, and the act stands', async () => {
    const { proxy, revoke } = Proxy.revocable<Row>({ id: 'r0', cases: 2, region: 'n' }, {});
    revoke();
    const act = await buildDashboard(defOf({ code: number((rows) => rows.length) })).createSession().declareAnalysis('code', { input: [proxy], cause });
    expect(act.result).toMatchObject({ ok: true, output: { value: 1 } });
    expect(wordOf(act)).toBe('given');
  });

  it('handed in for a table that is not here, they are nobody\'s: there is nothing to make the act again over', async () => {
    const act = await buildDashboard(defOf({ code: number(total) })).createSession().declareAnalysis('code', { input: own(), table: 'elsewhere', cause });
    expect(wordOf(act)).toBe('given');
    const lands = code(tenfold, [], 'elsewhere');
    const lost = await buildDashboard(defOf({ code: lands })).createSession().declareAnalysis('code', { input: own(), table: 'elsewhere', cause });
    expect([lost.commit, lost.gap?.detail]).toEqual([undefined, expect.stringContaining('elsewhere')]);
    // a test has its result all the same, and its commit says whose rows they were
    const test = defineAnalysis({ ...lands.def, kind: 'test', test: { statistic: 'made up', pValue: () => 0.01 } });
    const told = await buildDashboard(defOf({ code: test })).createSession().declareAnalysis('code', { input: own(), table: 'elsewhere', cause });
    expect([told.gap?.detail, told.commit?.value]).toEqual([expect.stringContaining('elsewhere'), expect.objectContaining({ pValue: 0.01, rows: 'given', lands: ['landed'] })]);
  });

  it('on a table with no key, rows that may land are the table\'s own', async () => {
    const def: DashboardDef = { ...defOf({ code: code(tenfold) }), data: { data: { rows: own() } } };
    expect(wordOf(await buildDashboard(def).createSession().declareAnalysis('code', { input: own(), cause }))).toBeUndefined();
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
    return { asked, session: buildDashboard(defOf(analyses), { providers: { data: provider } }).createSession() };
  }
  const CUT = { builtin: 'aggregate', table: 'data', name: 'per_region', ops: 1, groupBy: ['region'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'cases' }] } }] } as const;

  it('is not read for an act that leaves nothing behind: whether these are its rows is not known', async () => {
    const { asked, session } = behind({ code: number(total) });
    expect(wordOf(await session.declareAnalysis('code', { input: own(), cause }))).toBe('given');
    expect(asked).toEqual([]);
  });

  it.each<[string, Row[], readonly string[], 'given' | undefined]>([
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

  it.each<[string, Row[], 'given' | undefined]>([['its own rows', own(), undefined], ['other rows', tens(), 'given']])('that answers after the run is waited for: %s', async (_, input, word) => {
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
    const session = buildDashboard(def).createSession();
    const act = await session.declareAnalysis('fit', { input: own(), cause });
    expect(act.result.ok).toBe(true);
    expect(wordOf(act)).toBe('given');
    expect(await buildDashboard(def).createSession().declareAnalysis('fit', { cause })).toMatchObject({ result: { ok: false } });
  });

  /** A formula of `data` that runs over the rows of `beside`, so its values are placed on `data` by key. */
  const beside = (rows: readonly Row[]): DashboardDef => {
    const def = defOf({ ten: { builtin: 'formula', expression: 'cases * 10', name: 'ten', table: 'data' } });
    return { ...def, data: { ...def.data, beside: { rows: [...rows], key: 'id' } } };
  };
  it('whose values cannot be placed: the table does not give this answer', async () => {
    const twice = [...own().slice(1), own()[1]!];
    const act = await buildDashboard(beside(twice)).createSession().declareAnalysis('ten', { table: 'beside', input: own(), cause });
    expect(act.commit!.value).toMatchObject({ table: 'beside', landsOn: 'data', rows: 'given' });
  });

  it('whose values lie on the same rows gives the same answer, in whatever order its rows are', async () => {
    const act = await buildDashboard(beside(own().reverse())).createSession().declareAnalysis('ten', { table: 'beside', input: own(), cause });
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
    const session = buildDashboard(beside(own().reverse()), { providers: { data: provider } }).createSession();
    const act = await session.declareAnalysis('ten', { table: 'beside', input: own(), cause });
    expect(act.commit!.value).toMatchObject({ table: 'beside', landsOn: 'data', rows: 'given' });
    expect(reads).toBe(2);
  });

  it('gets copies: the rows of the table can still be written on by their owner', async () => {
    const rows = own();
    const session = buildDashboard(defOf({ ten: { builtin: 'formula', expression: 'cases * 10', name: 'ten', table: 'data' } }, rows)).createSession();
    await session.declareAnalysis('ten', { input: own().reverse(), cause });
    expect(rows.some((row) => Object.isFrozen(row))).toBe(false);
  });

  it('answers with a cell that JSON cannot hold: a bigint, a number that is none', async () => {
    const [zones, stops] = [[{ zone: 'n', big: 7n, odd: Number.NaN }, { zone: 's', big: 8n, odd: 2 }], own().map((row) => ({ id: row['id'], zone: row['region'] }))];
    const def: DashboardDef = {
      ...defOf({ over: { builtin: 'bringOver', table: 'data', from: 'zones', columns: ['big', 'odd'] } }, stops),
      relations: [{ from: { table: 'data', column: 'zone' }, to: { table: 'zones', column: 'zone' } }],
    };
    // a definition cannot hold a bigint, so these rows come from the app's own provider
    const open = () => buildDashboard({ ...def, data: { ...def.data, zones: { rows: [{ zone: 'n', big: 0, odd: 0 }], key: 'zone' } } }, { providers: { zones: memoryProvider(zones, { tableName: 'zones' }) } }).createSession();
    const handed = stops.map((row) => ({ ...row })).reverse();
    expect(wordOf(await open().declareAnalysis('over', { input: handed, cause }))).toBeUndefined();
    for (const zone of ['n', 's']) expect(wordOf(await open().declareAnalysis('over', { input: handed.map((row) => ({ ...row, zone })), cause })), zone).toBe('given');
  });
});
