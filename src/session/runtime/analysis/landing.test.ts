/**
 * AN ANSWER OF OK MEANS SOMETHING IS THERE.
 *
 * One fault, two causes: an assistant asked for a calculated column, was told
 * ok, and found no column. Either the record named no table, and its default
 * was one the dashboard does not have (`../../../def/builtin/context.ts` ·
 * `unnamedTable`); or nothing the act computed was allowed to land, and it was
 * committed all the same (`./landing.ts`).
 *
 * Who holds a name, the table's own names included, is pinned in
 * `../../names/names.session.test.ts`; a filled table's rows in
 * `../../actFilledTable.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { flowChart } from 'footprintjs';
import { buildDashboard, type DashboardDef } from '../../../def/index.js';
import { defineAnalysis, type AnalysisModule, type ColumnsOutput, type DataRow, type TableOutput } from '../../../analysis/index.js';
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
const LEGS = [
  { id: 'x', region: 'west', state: 'present', minutes: 5 },
  { id: 'y', region: 'east', state: 'present', minutes: 7 },
] as unknown as DataRow[];
const table = (rows: readonly DataRow[]) => ({ rows: [...rows], key: 'id', absence: { field: 'state', states: ['present', 'unknown'] } });

/** One record of every built-in kind whose `table` may be left out, and what it gives over {@link STOPS}. */
const UNNAMED = {
  formula: { record: { builtin: 'formula', expression: 'minutes * 60', name: 'seconds' }, lands: 'seconds', gives: [7200, 0, 1800] },
  derive: { record: { builtin: 'derive', name: 'hours', column: { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'minutes' }, { lit: 60 }] } } }, lands: 'hours', gives: [2, null, 0.5] },
  clustering: { record: { builtin: 'clustering', column: 'minutes', k: 3 }, lands: 'cluster_id', gives: [2, 0, 1] },
  aggregate: {
    record: { builtin: 'aggregate', name: 'by_region', ops: 1, groupBy: ['region'], measures: [{ as: 'n', expr: { op: 'count', args: [{ col: 'minutes' }] } }, { as: 'mean', expr: { op: 'mean', args: [{ col: 'minutes' }] } }] },
    lands: 'by_region',
    gives: [{ region: 'north', n: 1, mean: 120 }, { region: 'south', n: 1, mean: 30 }],
  },
} as const;
type Kind = keyof typeof UNNAMED;
const KINDS = Object.keys(UNNAMED) as Kind[];

function defOf(main: string, analyses: DashboardDef['analyses'] = {}, extra: Partial<DashboardDef> = {}): DashboardDef {
  return { data: { [main]: table(STOPS), legs: table(LEGS) }, actors: { sheet: { actor: 'user', label: 'The sheet' } }, analyses, defaultTable: main, ...extra } as DashboardDef;
}
type Session = ReturnType<ReturnType<typeof buildDashboard>['createSession']>;
const sessionOf = (...args: Parameters<typeof buildDashboard>): Session => buildDashboard(...args).createSession();

/** What the act left behind: a column's values in the table's order, or the table it cut. */
async function left(s: Session, kind: Kind, of: string): Promise<unknown> {
  const { lands } = UNNAMED[kind];
  const rows = await s.viewQuery(kind === 'aggregate' ? { table: lands, limit: 10 } : { table: of, columns: ['id', lands], limit: 10 });
  if (!rows.ok) return `REFUSED: ${rows.rejected}`;
  return kind === 'aggregate' ? rows.rows : rows.rows.map((row) => row[lands]);
}

/** The records of a log as a build before this rule wrote them: without the table its dashboard settled. */
function withoutTable(s: Session, change: (value: Record<string, unknown>) => void = () => {}): string {
  const records = JSON.parse(JSON.stringify(s.log.records)) as { value: { def: Record<string, unknown> } & Record<string, unknown> }[];
  for (const { value } of records) {
    delete value.def['table'];
    change(value);
  }
  return JSON.stringify(records);
}

describe('a record that names no table', () => {
  describe.each(KINDS)('%s', (kind) => {
    const { record, gives } = UNNAMED[kind];

    /** The three ways an analysis reaches a session. */
    const WAYS: Record<string, (main: string) => Promise<{ s: Session; made: Awaited<ReturnType<Session['declareAnalysis']>> }>> = {
      'the definition declares it': async (main) => {
        const s = sessionOf(defOf(main, { mine: record as never }));
        return { s, made: await s.declareAnalysis('mine', { cause }) };
      },
      'the act brings it': async (main) => {
        const s = sessionOf(defOf(main));
        return { s, made: await s.declareAnalysis('mine', { def: record as never, cause: asAgent }) };
      },
      'the host registers it': async (main) => {
        const s = sessionOf(defOf(main));
        s.registerAnalysis('mine', record as never);
        return { s, made: await s.declareAnalysis('mine', { cause }) };
      },
    };

    it.each(Object.keys(WAYS))('is about the table its act reads, whatever that table is called: %s', async (way) => {
      for (const main of ['data', 'stops']) {
        const { s, made } = await WAYS[way]!(main);
        expect([main, made.result.ok, made.gap]).toEqual([main, true, undefined]);
        expect([main, await left(s, kind, main)]).toEqual([main, gives]);
        // the commit says which table that was; where the dashboard declares `data`, it is the record as it was written
        expect((made.commit!.value as { def: unknown }).def).toEqual({ ...record, id: 'mine', ...(main === 'data' ? {} : { table: 'stops' }) });
      }
    });

    it('is about the other table where the act names one', async () => {
      const s = sessionOf(defOf('stops'));
      const made = await s.declareAnalysis('mine', { def: record as never, table: 'legs', cause });
      expect(made.commit!.value).toMatchObject({ table: 'legs', def: { table: 'legs' } });
      expect(made.placement).toBeUndefined(); // it landed on the table it read
      expect(await left(s, kind, 'legs')).toHaveLength(2);
    });

    it('is the same declaration when an agent brings the definition’s own again', async () => {
      const s = sessionOf(defOf('stops', { mine: record as never }));
      const made = await s.declareAnalysis('mine', { def: record as never, cause: asAgent });
      expect([made.gap, s.analysisDeclaredBy('mine')]).toEqual([undefined, { by: 'definition' }]);
    });

    it('is replayed onto the table its commit says, from a log that did not write one', async () => {
      const s = sessionOf(defOf('stops', { mine: record as never }));
      await s.declareAnalysis('mine', { cause });
      const fresh = sessionOf(defOf('stops', { mine: record as never }));
      expect(await fresh.replay(withoutTable(s))).toMatchObject({ ok: true, landed: 1, reran: 1, filed: 0 });
      expect(await left(fresh, kind, 'stops')).toEqual(gives);
      expect(fresh.analysisDeclaredBy('mine')).toEqual({ by: 'definition' });
    });
  });

  it('reserves its column on the table it is about, so an agent’s own column does not take the name', async () => {
    const s = sessionOf(defOf('stops', { late: UNNAMED.formula.record as never }));
    const made = await s.declareAnalysis('mine', { def: { builtin: 'keyedColumn', table: 'stops', name: 'seconds', values: [['a', 1]] }, cause: asAgent });
    expect(made.gap?.detail).toContain('which analysis "late" is declared to write');
  });

  it('keeps the table a saved log says the values landed on, and says so where this dashboard has none of that name', async () => {
    const s = sessionOf(defOf('stops', { mine: UNNAMED.formula.record as never }));
    await s.declareAnalysis('mine', { cause });
    // as a dashboard that declares `data` recorded a run over its `stops`
    const log = withoutTable(s, (value) => Object.assign(value, { landsOn: 'data', missing: 0, unplaced: 0 }));
    const fresh = sessionOf(defOf('stops', { mine: UNNAMED.formula.record as never }));
    expect(await fresh.replay(log)).toMatchObject({ ok: true, landed: 1, filed: 1 });
    expect(fresh.gaps().at(-1)?.detail).toContain('no provider for table "data"');
    expect(await left(fresh, 'formula', 'stops')).toContain('REFUSED');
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
        const s = sessionOf(defOf('stops', { over: { builtin: 'formula', expression: 'minutes * 2', name: 'region' } }));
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
    const def = defOf('stops', { late: UNNAMED[kind].record as never });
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
