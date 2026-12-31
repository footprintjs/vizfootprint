/**
 * AN ANSWER OF OK MEANS SOMETHING IS THERE.
 *
 * One fault, two causes: an assistant asked for a calculated column, was told
 * ok, and found no column. Either the record it brought named no table, and
 * its column was for a table the dashboard does not have
 * (`../../../def/builtin/context.ts` · `unnamedTable`); or nothing the act
 * computed was allowed to land, and it was committed all the same
 * (`./landing.ts`).
 *
 * Who holds a name, the table's own names included, is pinned in
 * `../../names/names.session.test.ts`; a filled table's rows in
 * `../../actFilledTable.test.ts`; the assistant's own tool, held for a
 * person's yes too, in `../../../agent/agentDoor.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { flowChart } from 'footprintjs';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import { type AnalysisModule, type ColumnsOutput, type TableOutput } from '../../../analysis/index.js';
import { allCalculations, defineAnalysis, type DataRow } from '../../../calculations/index.js';
import { memoryProvider, reject, type DataProvider } from '../../../data/index.js';
import { fakeSqlBackend } from '../../../data/sqlConnection.coverage.helpers.js';
import type { Cause } from '../../../cause/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const asAgent: Cause = { requestedBy: 'agent', computedBy: 'agent', intent: 'a test' };

/** Three stops. The second one's minutes are unknown, and its cell holds the 0 the source wrote there. */
const STOPS = [
  { id: 'a', region: 'north', state: 'present', minutes: 120 },
  { id: 'b', region: 'north', state: 'unknown', minutes: 0 },
  { id: 'c', region: 'south', state: 'present', minutes: 30 },
] as unknown as DataRow[];
/** Two legs. Their table says that a cell is unknown in a column of another name, and the first one's minutes are. */
const LEGS = [
  { id: 'a', region: 'west', how: 'unknown', minutes: 0 },
  { id: 'y', region: 'west', how: 'present', minutes: 7 },
] as unknown as DataRow[];
const table = (rows: readonly DataRow[], field = 'state') => ({ rows: [...rows], key: 'id', absence: { field, states: ['present', 'unknown'] } });

/** One record of every built-in kind whose `table` may be left out, and what it gives over each of the two tables. */
const UNNAMED = {
  formula: { record: { builtin: 'formula', expression: 'minutes * 60', name: 'seconds' }, lands: 'seconds', stops: [7200, 0, 1800], legs: [0, 420] },
  derive: { record: { builtin: 'derive', name: 'hours', column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'minutes' }, { lit: 60 }] } } }, lands: 'hours', stops: [2, null, 0.5], legs: [null, 7 / 60] },
  clustering: { record: { builtin: 'clustering', column: 'minutes', k: 3 }, lands: 'cluster_id', stops: [2, 0, 1], legs: [0, 1] },
  aggregate: {
    record: { builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'minutes' }] } }, { as: 'mean', expr: { op: 'mean', args: [{ col: 'minutes' }] } }] },
    lands: 'by_region',
    stops: [{ region: 'north', n: 1, mean: 120 }, { region: 'south', n: 1, mean: 30 }],
    legs: [{ region: 'west', n: 1, mean: 7 }],
  },
} as const;
type Kind = keyof typeof UNNAMED;

function defOf(main: string, analyses: DashboardDef['analyses'] = {}, extra: Partial<DashboardDef> = {}): DashboardDef {
  return { data: { [main]: table(STOPS), legs: table(LEGS, 'how') }, actors: { sheet: { actor: 'user', label: 'The sheet' } }, analyses, defaultTable: main, ...extra } as DashboardDef;
}
type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;
type Made = Awaited<ReturnType<Session['declareAnalysis']>>;
const sessionOf = (def: DashboardDef, options: Parameters<typeof buildDashboard>[1] = {}): Session => buildDashboard(def, { analyses: allCalculations, ...options }).createSession();

/** What the act left behind: a column's values in the table's order, or the table it cut. */
async function left(s: Session, kind: Kind, of: string): Promise<unknown> {
  const { lands } = UNNAMED[kind];
  const rows = await s.viewQuery(kind === 'aggregate' ? { table: lands, limit: 10 } : { table: of, columns: ['id', lands], limit: 10 });
  if (!rows.ok) return `REFUSED: ${rows.rejected}`;
  return kind === 'aggregate' ? rows.rows : rows.rows.map((row) => row[lands]);
}

/** The ways an analysis reaches a session. */
const WAYS = ['the definition declares it', 'the host registers it', 'a person’s act brings it', 'an agent’s act brings it'] as const;
const brings = (way: Way) => way === 'a person’s act brings it' || way === 'an agent’s act brings it';
/** Every commit of an agent says whose declaration it ran. */
const saysWhose = (way: Way) => (way === 'an agent’s act brings it' ? { declaredBy: 'agent' } : {});
/** The ways an act comes to read a table: the definition's default, the one it names, or the session's own default. */
const READS = {
  'the dashboard’s default table': { over: 'stops', options: {}, names: {} },
  'the table the act names': { over: 'legs', options: {}, names: { table: 'legs' } },
  'the session’s own default table': { over: 'legs', options: { defaultTable: 'legs' }, names: {} },
} as const;
type Way = (typeof WAYS)[number];
type Reads = keyof typeof READS;
const reads = Object.keys(READS) as Reads[];

/** An act that runs {@link UNNAMED}'s record as the analysis `mine`, on a dashboard whose first table is called `main`. `named` is what the record says beside it. */
async function run(kind: Kind, way: Way, over: Reads, main = 'stops', named: { readonly table?: string } = {}): Promise<{ s: Session; made: Made }> {
  const record = { ...UNNAMED[kind].record, ...named } as never;
  const { options, names } = READS[over];
  const s = buildDashboard(defOf(main, way === 'the definition declares it' ? { mine: record } : {}), { analyses: allCalculations }).createSession(options);
  if (way === 'the host registers it') s.registerAnalysis('mine', record);
  return { s, made: await s.declareAnalysis('mine', { ...(brings(way) ? { def: record } : {}), ...names, cause: way === 'an agent’s act brings it' ? asAgent : cause }) };
}

/** The same log in a session that has seen nothing, and what the replay answered. */
async function replayed(log: string, def: DashboardDef = defOf('stops')): Promise<{ fresh: Session; result: Awaited<ReturnType<Session['replay']>> }> {
  const fresh = sessionOf(def);
  return { fresh, result: await fresh.replay(log) };
}

describe.each(['formula', 'derive', 'clustering'] as const)('a %s that names no table, on a dashboard without a table "data"', (kind) => {
  const { record } = UNNAMED[kind];

  describe.each(WAYS.filter(brings))('%s', (way) => {
    it.each(reads)('the column is on the table the act reads, and the commit says which (%s)', async (reading) => {
      const { over } = READS[reading];
      const { s, made } = await run(kind, way, reading);
      expect([made.result.ok, made.gap, made.placement]).toEqual([true, undefined, undefined]);
      expect(await left(s, kind, over)).toEqual(UNNAMED[kind][over]);
      expect(made.commit!.value).toEqual({ id: 'mine', table: over, def: { ...record, id: 'mine', table: over }, ...saysWhose(way) });
      const { fresh, result } = await replayed(JSON.stringify(s.log.records));
      expect(result).toMatchObject({ ok: true, landed: 1, reran: 1, filed: 0 });
      expect(await left(fresh, kind, over)).toEqual(UNNAMED[kind][over]);
    });
  });

  describe.each(WAYS.filter((way) => !brings(way)))('%s', (way) => {
    it.each(reads)('it is taken as it is written: the act is refused, and what the refusal says to do is enough (%s)', async (reading) => {
      const { over } = READS[reading];
      const { s, made } = await run(kind, way, reading);
      expect([made.result.ok, made.commit, s.log.records.length]).toEqual([false, undefined, 0]);
      expect(made.gap).toMatchObject({
        code: kind === 'derive' ? 'derive-source-refused' : 'needs-backend-data',
        detail: `no provider for table "data" — the record of analysis "mine" names no table, so its columns are for "data"; this act read "${over}": name that table in the record`,
      });
      const named = await run(kind, way, reading, 'stops', { table: over });
      expect([named.made.gap, named.made.placement, await left(named.s, kind, over)]).toEqual([undefined, undefined, UNNAMED[kind][over]]);
    });
  });

  it.each(WAYS)('where there is a table "data" it is for that one, and is committed as it was written: %s', async (way) => {
    const { s, made } = await run(kind, way, 'the dashboard’s default table', 'data');
    expect(await left(s, kind, 'data')).toEqual(UNNAMED[kind].stops);
    expect(made.commit!.value).toEqual({ id: 'mine', table: 'data', def: { ...record, id: 'mine' }, ...saysWhose(way) });
  });
});

describe('an aggregate that names no table', () => {
  const { record } = UNNAMED.aggregate;

  describe.each(WAYS)('%s', (way) => {
    it.each(reads)('it is cut from the rows the act reads, without the cells their table calls unknown (%s)', async (reading) => {
      const { over } = READS[reading];
      const { s, made } = await run('aggregate', way, reading);
      expect(await left(s, 'aggregate', over)).toEqual(UNNAMED.aggregate[over]);
      // the act says which table that was; the record stays as it was written
      expect(made.commit!.value).toEqual({ id: 'mine', table: over, def: { ...record, id: 'mine' }, ...saysWhose(way) });
      const { fresh, result } = await replayed(JSON.stringify(s.log.records));
      expect(result).toMatchObject({ ok: true, landed: 1, reran: 1, filed: 0 });
      expect(await left(fresh, 'aggregate', over)).toEqual(UNNAMED.aggregate[over]);
    });
  });

  it('is the same declaration when an agent brings the definition’s own again', async () => {
    const s = sessionOf(defOf('stops', { mine: record as never }));
    const made = await s.declareAnalysis('mine', { def: record as never, cause: asAgent });
    expect([made.gap, s.analysisDeclaredBy('mine')]).toEqual([undefined, { by: 'definition' }]);
  });
});

describe('a record run over another table than the one its column is for', () => {
  it('names none, and there is a table "data": the cells its rows call unknown are left out, and each value goes to the row with its key', async () => {
    const s = sessionOf(defOf('data', { hours: UNNAMED.derive.record as never }));
    const made = await s.declareAnalysis('hours', { table: 'legs', cause });
    // leg "a" is unknown, and no row of "data" is called "y"
    expect(made.placement).toMatchObject({ landsOn: 'data', missing: 2, unplaced: 1 });
    expect(await left(s, 'derive', 'data')).toEqual([null, null, null]);
  });

  it('names one: it keeps that table’s words for a missing cell, and is refused over rows that do not have them', async () => {
    const s = sessionOf(defOf('stops', { cut: { ...UNNAMED.aggregate.record, table: 'stops' } as never }));
    const made = await s.declareAnalysis('cut', { table: 'legs', cause });
    expect(made.commit).toBeUndefined();
    expect(made.gap?.detail).toContain('this aggregate keeps the absence law of "state", which table "legs" does not have');
  });

  it('keeps the table it was given when an act brought it: the values go to the rows with their keys', async () => {
    const s = sessionOf(defOf('stops'));
    await s.declareAnalysis('mine', { def: UNNAMED.formula.record as never, cause });
    const again = await s.declareAnalysis('mine', { table: 'legs', cause });
    expect(again.commit!.value).toMatchObject({ table: 'legs', landsOn: 'stops', missing: 2, unplaced: 1, def: { table: 'stops' } });
    expect(await left(s, 'formula', 'stops')).toEqual([0, null, null]);
    // …and its name is held there: an agent's column does not take it
    const mine = await s.declareAnalysis('other', { def: { builtin: 'keyedColumn', table: 'stops', name: 'seconds', values: [['a', 1]] }, cause: asAgent });
    expect(mine.gap?.detail).toContain('column "seconds" on table "stops", which analysis "mine" holds');
  });

  it('asks the words of a table by its own name, also when every object has one: "constructor"', async () => {
    const rows = [{ id: 'a', minutes: 120 }] as unknown as DataRow[];
    const s = sessionOf({ data: { constructor: { rows, key: 'id' } }, actors: { sheet: { actor: 'user', label: 'The sheet' } }, defaultTable: 'constructor' } as unknown as DashboardDef);
    const made = await s.declareAnalysis('mine', { def: UNNAMED.derive.record as never, cause });
    expect([made.gap, await left(s, 'derive', 'constructor')]).toEqual([undefined, [2]]);
  });
});

describe('a session saved by version 11.4.0', () => {
  /** A step as that version wrote it, letter for letter: a record that names no table was committed as it came. */
  const step = (id: string, parent: string | null, value: { readonly id: string } & Record<string, unknown>, requestedBy = 'agent') => ({
    id,
    parent,
    viewId: `analysis:${value.id}`,
    actorMeta: { actor: 'system' },
    kind: 'point',
    field: '__analysis__',
    value,
    clientViewIds: [`analysis:${value.id}`],
    predicateSQL: '("__analysis__" IN ([object Object]))',
    cause: { requestedBy, computedBy: 'system', intent: 't' },
    ts: Number(id.slice(1)) - 1,
  });
  const x = (id: string, times: number, names: { readonly table?: string } = {}) => ({ builtin: 'formula', name: 'x', expression: `minutes * ${times}`, ...names, id });
  const A = step('s1', null, { id: 'A', table: 'stops', def: x('A', 60, { table: 'stops' }) });
  /** It names no table: that version answered ok, and its column landed nowhere. */
  const B = step('s2', 's1', { id: 'B', table: 'stops', def: x('B', 2) });
  /** …so the column it takes over is still A's, and it says so. */
  const C = step('s3', 's2', { id: 'C', table: 'stops', def: x('C', 3, { table: 'stops' }), supersedes: [{ kind: 'column', name: 'x', table: 'stops', heldBy: 'A' }] });
  const xOf = async (s: Session) => {
    const rows = await s.viewQuery({ table: 'stops', columns: ['x'], limit: 10 });
    return rows.ok ? rows.rows.map((row) => row['x']) : rows.rejected;
  };

  it.each([
    ['a column that landed nowhere is not put over one that landed', [A, B], [7200, 0, 1800]],
    ['a later step that took the name from the first one is not refused', [A, B, C], [360, 0, 90]],
  ] as const)('replays to what it was: %s', async (_, log, column) => {
    const { fresh, result } = await replayed(JSON.stringify(log));
    expect(result).toMatchObject({ ok: true, landed: log.length, filed: 1 });
    expect(await xOf(fresh)).toEqual(column);
    // nothing to do about it is said: a step in the log cannot be written again
    expect(fresh.gaps().map((gap) => gap.detail)).toEqual(['no provider for table "data"']);
  });

  it('that ran an unnamed record over a second table: the column still lands nowhere, and the aggregate’s numbers are right now', async () => {
    const late = step('s1', null, { id: 'late', table: 'legs', def: { ...UNNAMED.formula.record, id: 'late' } }, 'user');
    const cut = step('s2', 's1', { id: 'cut', table: 'legs', def: { ...UNNAMED.aggregate.record, id: 'cut' } }, 'user');
    const { fresh, result } = await replayed(JSON.stringify([late, cut]), defOf('stops', { late: UNNAMED.formula.record as never, cut: UNNAMED.aggregate.record as never }));
    expect(result).toMatchObject({ ok: true, landed: 2, filed: 1 });
    expect(await left(fresh, 'formula', 'stops')).toContain('REFUSED');
    expect(await left(fresh, 'formula', 'legs')).toContain('REFUSED');
    // that version counted the unknown leg too: n 2, mean 3.5
    expect(await left(fresh, 'aggregate', 'legs')).toEqual(UNNAMED.aggregate.legs);
    // both are still the definition's own
    expect(['late', 'cut'].map((id) => fresh.analysisDeclaredBy(id))).toEqual([{ by: 'definition' }, { by: 'definition' }]);
  });
});

/** An act that lands these columns, each with one number a row; `test` makes it a test with a result of its own. */
function lands(id: string, columns: readonly string[], onto = 'stops', test = false): AnalysisModule<readonly DataRow[], ColumnsOutput> {
  return defineAnalysis<readonly DataRow[], ColumnsOutput>({
    id,
    kind: test ? 'test' : 'transform',
    produces: 'columns',
    inputs: [],
    build: () => flowChart<Record<string, unknown>>('fill', (scope) => { for (const name of columns) scope.$setValue(name, Array.from({ length: scope.$getArgs<{ rows: number }>().rows }, (_, i) => i)); }, 'fill').build(),
    toRunInput: (rows) => ({ rows: rows.length }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table: onto, columns: Object.fromEntries(columns.map((name) => [name, { type: 'int' as const }])) } }),
    ...(test ? { test: { statistic: 'z', pValue: () => 0.01 } } : {}),
  });
}

/** An act that answers with these rows, for the declared table a definition says it fills. */
function fills(rows: readonly DataRow[]): AnalysisModule<readonly DataRow[], TableOutput> {
  return defineAnalysis<readonly DataRow[], TableOutput>({
    id: 'late',
    kind: 'transform',
    produces: 'table',
    inputs: [],
    build: () => flowChart<Record<string, unknown>>('fill', (scope) => { scope.$setValue('rows', [...rows]); }, 'fill').build(),
    toRunInput: () => ({}),
    readOutput: () => ({ ok: true, output: { as: 'table', name: 'ends', schema: { id: 'string', region: 'string' }, rows } }),
  });
}

/** The library's memory engine over {@link STOPS}, with one door changed. */
function engine(change: Partial<DataProvider>): { providers: Record<string, DataProvider> } {
  return { providers: { stops: Object.assign(memoryProvider([...STOPS], { tableName: 'stops' }), change) } };
}

const TAKEN = 'would write column "region" over the declared source column "region" of table "stops" — a computed column may not take a source column\'s name';

describe('an act that can leave nothing behind', () => {
  const NOTHING: Record<string, { readonly run: () => Promise<{ s: Session; made: Awaited<ReturnType<Session['declareAnalysis']>> }>; readonly gap: { code: string; target: string; detail: string } }> = {
    'its one column has a source column’s name': {
      run: async () => {
        const s = sessionOf(defOf('stops', { over: { builtin: 'formula', expression: 'minutes * 2', name: 'region', table: 'stops' } }));
        return { s, made: await s.declareAnalysis('over', { cause }) };
      },
      gap: { code: 'guard-failed', target: 'region', detail: `analysis "over" ${TAKEN}` },
    },
    'its columns land on a table nothing provides': {
      run: async () => {
        const s = sessionOf(defOf('stops', { ghost: lands('ghost', ['score'], 'ghosts') }));
        return { s, made: await s.declareAnalysis('ghost', { cause }) };
      },
      gap: { code: 'needs-backend-data', target: 'ghosts', detail: 'no provider for table "ghosts"' },
    },
    'its record names a table nothing provides': {
      run: async () => {
        const s = sessionOf(defOf('stops', { late: { ...UNNAMED.formula.record, table: 'gone' } }));
        return { s, made: await s.declareAnalysis('late', { cause }) };
      },
      gap: { code: 'needs-backend-data', target: 'gone', detail: 'no provider for table "gone"' },
    },
    'it answers with no column at all': {
      run: async () => {
        const s = sessionOf(defOf('stops', { none: lands('none', []) }));
        return { s, made: await s.declareAnalysis('none', { cause }) };
      },
      gap: { code: 'guard-failed', target: 'none', detail: 'analysis "none" answered with no column, so there is nothing to land' },
    },
    'its table has a declared table’s name': {
      run: async () => {
        const s = sessionOf(defOf('stops', { cut: { ...UNNAMED.aggregate.record, name: 'legs' } as never }));
        return { s, made: await s.declareAnalysis('cut', { cause }) };
      },
      gap: { code: 'derive-invalid', target: 'legs', detail: expect.stringContaining('a computed table may not take a declared table\'s name') as unknown as string },
    },
    'its table’s engine never said which columns are its own': {
      run: async () => {
        const s = sessionOf(defOf('stops', { score: lands('score', ['score']) }), engine({ columns: async () => reject('memory', 'columns', 'no-backend-connection', 'the catalogue is unreachable') }));
        return { s, made: await s.declareAnalysis('score', { cause }) };
      },
      gap: { code: 'needs-backend-data', target: 'stops', detail: 'analysis "score" produced columns, but table "stops" could not say which columns are its own: the catalogue is unreachable' },
    },
    'its table is on an engine that takes no new column': {
      run: async () => {
        const def = defOf('stops', { score: lands('score', ['score']) });
        const s = sessionOf({ ...def, data: { ...def.data, stops: { ...def.data['stops']!, engine: 'wasm' } } } as DashboardDef, { openSqlConnection: async () => fakeSqlBackend() });
        return { s, made: await s.declareAnalysis('score', { cause }) };
      },
      gap: {
        code: 'needs-backend-data',
        target: 'stops',
        detail: 'analysis "score" produced columns, but the engine of table "stops" (wasm) takes no new column (canMaterialize: false). Declare engine "memory" for "stops", or bring the column with its data.',
      },
    },
  };

  it.each(Object.keys(NOTHING))('is refused before its commit: %s', async (why) => {
    const { s, made } = await NOTHING[why]!.run();
    expect([made.result.ok, made.commit, made.materialized]).toEqual([false, undefined, undefined]);
    expect(made.gap).toMatchObject({ ...NOTHING[why]!.gap, op: 'declareAnalysis' });
    // the session is as it was, and the reason is on the ledger once
    expect([s.log.records.length, s.cursor(), s.gaps().length]).toEqual([0, null, 1]);
  });

  it('says every reason when it brought several columns and none may land', async () => {
    const s = sessionOf(defOf('stops', { both: lands('both', ['region', 'minutes']) }));
    const made = await s.declareAnalysis('both', { cause });
    expect(made.commit).toBeUndefined();
    expect(s.gaps().map((gap) => gap.target)).toEqual(['region', 'minutes']);
  });

  it('is answered no at the act’s own door too', async () => {
    const s = sessionOf(defOf('stops'));
    const answer = await s.dispatch({ verb: 'analyze', analysisId: 'over', def: { builtin: 'formula', expression: 'minutes * 2', name: 'region' }, cause });
    expect(answer).toMatchObject({ ok: false, rejection: { code: 'guard-failed', detail: `analysis "over" ${TAKEN}` } });
    expect(s.log.records).toHaveLength(0);
  });

  it('never tries the write on an engine that declares it takes none', async () => {
    const tried: string[] = [];
    const s = sessionOf(defOf('stops', { score: lands('score', ['score']) }), engine({ capabilities: { canEvaluateSQL: false, canMaterialize: false }, materializeColumn: async (_, name) => (tried.push(name), { ok: true }) }));
    expect((await s.declareAnalysis('score', { cause })).commit).toBeUndefined();
    expect(tried).toEqual([]);
  });

  it('is never refused on a remembered list: the engine is asked first', async () => {
    const provider = memoryProvider([...STOPS], { tableName: 'stops' });
    const s = sessionOf(defOf('stops', { over: lands('over', ['region']) }), { providers: { stops: provider } });
    await s.overview();
    // the engine drops `region` after the build has read it
    const columns = provider.columns.bind(provider);
    provider.columns = async (name) => {
      const now = await columns(name);
      return Array.isArray(now) ? now.filter((column) => column.name !== 'region') : now;
    };
    expect((await s.declareAnalysis('over', { cause })).materialized).toEqual(['region']);
  });
});

describe('what stays an act, with the gap beside its commit', () => {
  it('one that lands some of its columns: each of the others is a gap, said once', async () => {
    const s = sessionOf(defOf('stops', { two: lands('two', ['region', 'score']) }));
    const made = await s.declareAnalysis('two', { cause });
    expect([made.result.ok, made.materialized, s.log.records.length]).toEqual([true, ['score'], 1]);
    expect(s.gaps().map((gap) => gap.detail)).toEqual([`analysis "two" ${TAKEN}`]);
  });

  it('a test that reported its result: the result stands, its budget is spent once, and the column it could not land is a gap', async () => {
    const s = sessionOf(defOf('stops', { probe: lands('probe', ['region'], 'stops', true) }));
    const made = await s.declareAnalysis('probe', { cause });
    expect([made.result.ok, made.hypothesis?.pValue, made.materialized, s.ledger().length]).toEqual([true, 0.01, [], 1]);
    expect(made.commit).toBeDefined();
    expect(made.gap?.detail).toBe(`analysis "probe" ${TAKEN}`);
  });

  it.each<[string, string, Partial<DataProvider>]>([
    ['nobody provides its table', 'elsewhere', {}],
    ['its engine takes no new column', 'stops', { capabilities: { canEvaluateSQL: false, canMaterialize: false } }],
  ])('a test whose column has no place, as %s: its commit says that it landed none', async (_, on, provider) => {
    const s = sessionOf(defOf('stops', { probe: lands('probe', ['score'], on, true) }), engine(provider));
    const made = await s.declareAnalysis('probe', { cause });
    expect([made.hypothesis?.pValue, made.materialized, made.gap?.code]).toEqual([0.01, [], 'needs-backend-data']);
    expect(made.commit!.value).toMatchObject({ id: 'probe', lands: [] });
  });

  it('one whose column the engine took since the library last read its columns: the write asks the engine, and the gap says so', async () => {
    const provider = memoryProvider([...STOPS], { tableName: 'stops' });
    const s = sessionOf(defOf('stops', { score: lands('score', ['score']) }), { providers: { stops: provider } });
    await s.overview();
    const columns = provider.columns.bind(provider);
    provider.columns = async (name) => {
      const now = await columns(name);
      return Array.isArray(now) ? [...now, { name: 'score', type: 'number' as const }] : now;
    };
    const made = await s.declareAnalysis('score', { cause });
    expect([made.result.ok, made.materialized, s.log.records.length]).toEqual([true, [], 1]);
    expect(made.gap?.detail).toContain('over the declared source column "score" of table "stops"');
  });

  it.each([
    ['is busy', async () => reject('memory', 'materializeColumn', 'backend-busy', 'the engine is busy'), 'needs-backend-data', 'the engine is busy'],
    ['has other rows than the values', async () => reject('memory', 'materializeColumn', 'row-count-mismatch', 'three rows, two values'), 'guard-failed', 'three rows, two values'],
    ['throws', async () => { throw new Error('the engine went away'); }, 'effect-failed', 'analysis "score" ran, but writing column "score" back into table "stops" threw: the engine went away'],
  ] as const)('one whose engine turns the write down: it %s', async (_, materializeColumn, code, detail) => {
    const s = sessionOf(defOf('stops', { score: lands('score', ['score']) }), engine({ materializeColumn }));
    const made = await s.declareAnalysis('score', { cause });
    expect([made.result.ok, made.materialized, s.log.records.length]).toEqual([true, [], 1]);
    expect(made.gap).toMatchObject({ code, detail, target: 'score' });
  });

  /** A log whose one step landed nothing, as a build before this rule kept it, and a session to replay it on. */
  const EARLIER: Record<string, { readonly log: () => Promise<{ log: string; fresh: Session }>; readonly detail: string }> = {
    'a column with a source column’s name': { log: () => renamed('formula', 'region'), detail: `analysis "late" ${TAKEN}` },
    'a table with a declared table’s name': { log: () => renamed('aggregate', 'legs'), detail: 'a computed table may not take a declared table\'s name' },
    'rows that are not the declared table’s': {
      log: async () => {
        const filled = (rows: readonly DataRow[]) => sessionOf(defOf('stops', { late: fills(rows) }, { data: { stops: table(STOPS), ends: { filledBy: 'late', key: 'id', columns: { id: {}, region: {} } } } }));
        const s = filled([{ id: 'x', region: 'west' }]);
        await s.declareAnalysis('late', { cause });
        return { log: JSON.stringify(s.log.records), fresh: filled([{ ref: 'x' }]) };
      },
      detail: 'none of the columns this table declares',
    },
  };

  /** The act under another name in its log: today's door would refuse it, a log written before kept it. */
  async function renamed(kind: Kind, name: string): Promise<{ log: string; fresh: Session }> {
    const def = defOf('stops', { late: { ...UNNAMED[kind].record, table: 'stops' } as never });
    const s = sessionOf(def);
    await s.declareAnalysis('late', { cause });
    const records = JSON.parse(JSON.stringify(s.log.records)) as { value: { def: { name: string } } }[];
    records[0]!.value.def.name = name;
    return { log: JSON.stringify(records), fresh: sessionOf(def) };
  }

  it.each(Object.keys(EARLIER))('a step of an earlier log that landed nothing: a replay keeps the step and files the gap again (%s)', async (what) => {
    const { log, fresh } = await EARLIER[what]!.log();
    expect(await fresh.replay(log)).toMatchObject({ ok: true, landed: 1, filed: 1 });
    expect(fresh.log.records).toHaveLength(1);
    expect(fresh.gaps().at(-1)).toMatchObject({ op: 'replay', detail: expect.stringContaining(EARLIER[what]!.detail) as unknown as string });
  });
});
