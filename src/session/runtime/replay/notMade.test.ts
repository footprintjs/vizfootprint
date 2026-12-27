/**
 * WHAT A REPLAY COULD NOT MAKE AGAIN, AND EVERYTHING THAT READS IT (`./notMade.ts`).
 *
 * An act over rows that the app handed in used to be made again over the table: another answer under the same name, and
 * no word of it. An act that failed left its name to an older column, and the next act computed on that one.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { type AnalysisModule, type ColumnsOutput, type RelatedRows, type TableOutput } from '../../../analysis/index.js';
import { allCalculations, correlationAnalysis, defineAnalysis, formulaAnalysis } from '../../../calculations/index.js';
import type { Cause } from '../../../cause/index.js';
import { memoryProvider, reject, type DataProvider, type Row } from '../../../data/index.js';
import { buildDashboard, layerAddress, type AnalysisSlot, type BuildDashboardOptions, type BuiltinAnalysisDecl, type DashboardDef } from '../../../def/index.js';
import { aggregateAnalysis } from '../../../calculations/derived/index.js';
import { openOrderedHistory, restoreOrderedHistory, type DeclareAnalysisOptions, type InteractionSession } from '../../index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const STOPS: readonly Row[] = [['a', 'n', 2], ['b', 's', 4], ['c', 's', 6]].map(([id, zone, minutes]) => ({ id, zone, minutes }));
const ZONES: readonly Row[] = [{ id: 'n', size: 1 }, { id: 's', size: 2 }, { id: 't', size: 3 }];
const ROADS: readonly Row[] = [['r1', 'n', 's'], ['r2', 's', 't']].map(([id, source, target]) => ({ id, source, target }));
/** The stops once more, in another order: what is computed here can land there by key. */
const FARES: readonly Row[] = [{ id: 'c', price: 9 }, { id: 'a', price: 7 }, { id: 'b', price: 8 }];
const ROWS: Record<string, readonly Row[]> = { stops: STOPS, zones: ZONES, roads: ROADS, fares: FARES };
/** The rows an app hands in: the table's, with every number ten times as large. */
const other = (table: string): Row[] => ROWS[table]!.map((row) => Object.fromEntries(Object.entries(row).map(([name, cell]) => [name, typeof cell === 'number' ? cell * 10 : cell])));

const defOf = (analyses: Record<string, AnalysisSlot> = {}, rest: Partial<DashboardDef> = {}): DashboardDef => ({
  data: Object.fromEntries(Object.entries(ROWS).map(([table, rows]) => [table, { rows: rows.map((row) => ({ ...row })), key: 'id' }])),
  defaultTable: 'stops',
  actors: { sheet: { actor: 'user', label: 'The sheet' } },
  relations: [
    { from: { table: 'stops', column: 'zone' }, to: { table: 'zones', column: 'id' } },
    { from: { table: 'roads', column: 'id' }, to: { table: 'zones', column: 'id' } },
  ],
  analyses,
  ...rest,
});
const open = (analyses: Record<string, AnalysisSlot> = {}, rest: Partial<DashboardDef> = {}, options: BuildDashboardOptions = {}): InteractionSession => buildDashboard(defOf(analyses, rest), { analyses: allCalculations, ...options }).createSession();

const formula = (name: string, expression: string, table = 'stops') => ({ builtin: 'formula', expression, name, table }) as const;
const cut = (name: string, col: string, table = 'stops', by = 'zone') => ({ builtin: 'aggregate', name, table, ops: 1, groupBy: [by], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col }] } }] }) as const;
const TWICE = formula('twice', 'minutes * 2');

/** Run a record under the name it lands, and answer the id of its commit. */
async function run(session: InteractionSession, id: string, options: Omit<DeclareAnalysisOptions, 'cause'> = {}): Promise<string> {
  const act = await session.declareAnalysis(id, { ...options, cause });
  expect([act.gap, act.commit?.id], id).toEqual([undefined, expect.any(String)]);
  return act.commit!.id;
}
const land = (session: InteractionSession, record: BuiltinAnalysisDecl & { readonly name: string }, options: Omit<DeclareAnalysisOptions, 'cause' | 'def'> = {}): Promise<string> =>
  run(session, record.name, { def: record, ...('table' in record ? { table: record.table } : {}), ...options });
const log = (session: InteractionSession): string => JSON.stringify(session.log.records);
/** One column of a table at the cursor, or that it has none. */
async function column(session: InteractionSession, name: string, table = 'stops'): Promise<unknown> {
  const read = await session.viewQuery({ table, columns: [name] });
  return read.ok ? read.rows.map((row) => row[name]) : read.rejected;
}
const none = (name: string, table = 'stops'): string => `table "${table}" has no column "${name}" to return`;

describe('an act over rows that the app handed in', () => {
  it('is not made again: its column is not here, and the answer says which and why', async () => {
    const live = open();
    const at = await land(live, TWICE, { input: other('stops') });
    expect(await column(live, 'twice')).toEqual([40, 80, 120]);

    const again = open();
    expect(await again.replay(log(live))).toMatchObject({
      ok: true, landed: 1, reran: 0, filed: 0,
      notMade: [{
        commitId: at, analysisId: 'twice', names: [{ kind: 'column', name: 'twice', table: 'stops' }], reason: 'rows-given',
        words: `commit ${at} ran analysis "twice" over rows that the app handed in, and no log carries them: column "twice" on table "stops" is not here until it is run again`,
      }],
    });
    expect([await column(again, 'twice'), again.gaps()]).toEqual([none('twice'), []]);
    // the app runs it again, with its rows, and then it is here
    await run(again, 'twice', { input: other('stops') });
    expect(await column(again, 'twice')).toEqual([40, 80, 120]);
  });

  it('says every name it landed, and nothing for an act that landed none', async () => {
    const layout = { builtin: 'layout', algo: 'layered', table: 'zones', edges: 'roads', from: 'source', to: 'target' } as const;
    const ties = [{ from: { table: 'roads', column: 'source' }, to: { table: 'zones', column: 'id' } }, { from: { table: 'roads', column: 'target' }, to: { table: 'zones', column: 'id' } }];
    const def = [{ places: layout, per: { builtin: 'groupBy', by: 'zone', measure: 'minutes' } } as const, { relations: ties }] as const;
    const live = open(...def);
    const at = await run(live, 'places', { table: 'zones', input: other('zones').slice(1) });
    await run(live, 'per', { input: other('stops') });
    expect(live.log.records.map(({ value }) => (value as { rows?: unknown }).rows)).toEqual(['given', 'given']);
    const again = await open(...def).replay(log(live));
    expect(again).toMatchObject({ ok: true, filed: 0, notMade: [{ commitId: at, names: [{ name: 'x' }, { name: 'y' }], words: expect.stringContaining('column "x" on table "zones" and column "y" on table "zones" are not here until it is run again') }] });
    // …and where there is nothing to say, there is no such list
    expect('notMade' in (await open(...def).replay(log(live).replaceAll('"rows":"given",', '')))).toBe(false);
  });

  it('leaves no older column of its name in its place, and an act after it lands the name as ever', async () => {
    const live = open();
    const first = await land(live, TWICE);
    const second = await land(live, TWICE, { input: other('stops') });
    const third = await land(live, formula('twice', 'minutes * 3'));
    const again = open();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 2, filed: 0, notMade: [{ commitId: second }] });
    for (const [at, values] of [[first, [4, 8, 12]], [second, none('twice')], [third, [6, 12, 18]]] as const) {
      again.seek(at);
      expect(await column(again, 'twice'), at).toEqual(values);
    }
  });

  it('is missing on its own path only', async () => {
    const live = open();
    const first = await land(live, TWICE);
    const given = await land(live, TWICE, { input: other('stops') });
    live.seek(first);
    const aside = await land(live, formula('more', 'twice + 1'));
    const again = open();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, filed: 0, notMade: [{ commitId: given }] });
    again.seek(aside);
    expect([await column(again, 'twice'), await column(again, 'more')]).toEqual([[4, 8, 12], [5, 9, 13]]);
  });

  it('is a table that is not here, where it cut one or filled one', async () => {
    const def = [{ fill: aggregateAnalysis({ ...cut('ignored', 'minutes'), table: 'stops' }) }, { data: { ...defOf().data, made: { columns: { zone: {}, total: {} }, filledBy: 'fill' } } }] as const;
    const live = open(...def);
    const filled = await run(live, 'fill', { input: other('stops') });
    const made = await land(live, cut('by_zone', 'minutes'), { input: other('stops') });
    expect([await column(live, 'total', 'made'), await column(live, 'total', 'by_zone')]).toEqual([[20, 100], [20, 100]]);
    const again = open(...def);
    expect(await again.replay(log(live))).toMatchObject({
      ok: true, reran: 0, filed: 0,
      notMade: [
        { commitId: filled, names: [{ kind: 'table', name: 'made', table: 'made' }], words: expect.stringContaining('table "made" is not here until it is run again') },
        { commitId: made, names: [{ kind: 'table', name: 'by_zone', table: 'by_zone' }] },
      ],
    });
    expect(again.tablesAt()).toEqual([...Object.keys(ROWS), 'made']);
    expect(await again.viewQuery({ table: 'made' })).toMatchObject({ ok: false });
  });

  it.each(['stops', 'fares'])('needs no code here: the commit says what it landed, and on which table: %s', async (table) => {
    const live = open({ K: formulaAnalysis({ expression: 'minutes * 5', name: 'five', table }) });
    await run(live, 'K', { table: 'stops', input: other('stops') });
    expect(await open().replay(log(live))).toMatchObject({ ok: true, filed: 0, notMade: [{ analysisId: 'K', names: [{ kind: 'column', name: 'five', table }], reason: 'rows-given' }] });
  });

  it('counts a name that the table itself holds as the table\'s: it is not missing', async () => {
    const live = open();
    await land(live, TWICE, { input: other('stops') });
    await land(live, formula('more', 'twice + 1'));
    // this dashboard has come to declare a column of that name
    const again = open({}, { data: { ...defOf().data, stops: { rows: STOPS.map((row) => ({ ...row, twice: 7 })), key: 'id' } } });
    const opened = await again.replay(log(live));
    expect(opened).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect('notMade' in opened).toBe(false);
    expect([await column(again, 'twice'), await column(again, 'more')]).toEqual([[7, 7, 7], [8, 8, 8]]);
  });

  it('counts a table that the dashboard has come to declare as the declared one: it is not missing', async () => {
    const live = open();
    await land(live, cut('by_zone', 'minutes'), { input: other('stops') });
    await land(live, formula('half', 'total / 2', 'by_zone'));
    const again = open({}, { data: { ...defOf().data, by_zone: { rows: [{ zone: 'n', total: 100 }, { zone: 's', total: 50 }], key: 'zone' } } });
    const opened = await again.replay(log(live));
    expect(opened).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect('notMade' in opened).toBe(false);
    expect(await column(again, 'half', 'by_zone')).toEqual([50, 25]);
  });

  it('keeps a saved history whole: it opens, and says the same', async () => {
    const identity = { stream: 'steps', generation: 'one', dataRevision: 'rows' };
    const history = openOrderedHistory(open(), identity);
    expect('notMade' in history).toBe(false);
    const at = await land(history.session, TWICE, { input: other('stops') });
    const saved = await history.checkpoint();
    const again = await restoreOrderedHistory(() => open(), identity, saved.body, saved.sha256);
    expect(again.notMade).toMatchObject([{ commitId: at, reason: 'rows-given' }]);
    expect(await column(again.session, 'twice')).toBe(none('twice'));
    // …and it can be saved and opened once more, as itself
    const twiceSaved = await again.checkpoint();
    expect((await restoreOrderedHistory(() => open(), identity, twiceSaved.body, twiceSaved.sha256)).notMade).toEqual(again.notMade);
  });

  it('of an older log is made again over the table, as before: that log does not say whose rows they were', async () => {
    const live = open();
    await land(live, TWICE, { input: other('stops') });
    const again = open();
    expect(await again.replay(log(live).replace('"rows":"given",', ''))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    expect(await column(again, 'twice')).toEqual([4, 8, 12]);
  });

  it('keeps its names its own: an assistant may not take one, though nothing stands under it', async () => {
    const live = open({ T: TWICE });
    await run(live, 'T', { input: other('stops') });
    await land(live, cut('by_zone', 'minutes'), { input: other('stops') });
    const again = open({ T: TWICE });
    await again.replay(log(live));
    for (const [record, name] of [[TWICE, 'column "twice"'], [cut('by_zone', 'minutes'), 'table "by_zone"']] as const) {
      const taken = await again.declareAnalysis('mine', { def: record, cause: { requestedBy: 'agent', computedBy: 'agent' } });
      expect([taken.commit, taken.gap?.detail], name).toEqual([undefined, expect.stringContaining(name)]);
    }
  });
});

type Look = (rows: readonly Row[], related: RelatedRows) => unknown;
/** Code that lands `seen`: one value for each of its rows. It says that it reads no column of its own table, unless `inputs` names one. */
const seeing = (look: Look, { table = 'stops', inputs = [], reads = [] }: { readonly table?: string; readonly inputs?: readonly string[]; readonly reads?: readonly string[] } = {}): AnalysisModule<readonly Row[], ColumnsOutput> =>
  defineAnalysis<readonly Row[], ColumnsOutput>({
    id: 'seeing',
    kind: 'transform',
    produces: 'columns',
    inputs: inputs.map((column) => ({ column })),
    ...(reads.length === 0 ? {} : { reads }),
    build: () => flowChart<Record<string, unknown>>('look', (scope) => scope.$setValue('seen', scope.$getArgs<{ values: unknown }>().values), 'look').build(),
    toRunInput: (rows, related) => ({ values: look(rows, related) }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table, columns: { seen: { type: 'float' } } } }),
  });

/** Code that fills the declared table `made` with these rows. */
function filling(rowsFor: (rows: readonly Row[], related: RelatedRows) => readonly Row[], reads: readonly string[] = []): AnalysisModule<readonly Row[], TableOutput> {
  let filled: readonly Row[] = [];
  return defineAnalysis<readonly Row[], TableOutput>({
    id: 'filling',
    kind: 'transform',
    produces: 'table',
    inputs: [],
    ...(reads.length === 0 ? {} : { reads }),
    build: () => flowChart<Record<string, unknown>>('look', (scope) => scope.$setValue('done', true), 'look').build(),
    toRunInput: (rows, related) => { filled = rowsFor(rows, related); return {}; },
    readOutput: () => ({ ok: true, output: { as: 'table', name: 'made', schema: { id: 'string', minutes: 'float', twice: 'float' }, rows: filled } }),
  });
}

/**
 * One act that is missing after an opening, and an act that reads it. The missing one is `first`; `second` answers the
 * names that are then missing too, as `kind name on table`.
 */
interface Pair {
  readonly missing: string;
  readonly first: (session: InteractionSession, given: boolean) => Promise<string>;
  readonly second: (session: InteractionSession) => Promise<string>;
  readonly names: readonly string[];
  /** The second act is code: nobody can say that it read the column, only that it had been landed on this table that it read. */
  readonly code?: ' over table "stops"' | ', which also reads table "stops"';
  /** The second act read it through a pick on it, which had chosen its rows. */
  readonly picked?: true;
}
/** The first act: a column or a table, over handed-in rows, or in code under the id `K` that the opening dashboard does not have. */
const columnOn = (name: string, expression: string, table: string) => (session: InteractionSession, given: boolean): Promise<string> =>
  given ? land(session, formula(name, expression, table), { input: other(table) }) : run(session, 'K', { def: formulaAnalysis({ expression, name, table }), table });
const pick = (session: InteractionSession, field: string): Promise<unknown> => session.dispatch({ verb: 'filter', viewId: 'sheet', field, range: [0, 1000], cause });

const PAIRS: Record<string, Pair> = {
  'a formula over the column': { missing: 'column "twice" on table "stops"', first: columnOn('twice', 'minutes * 2', 'stops'), second: (s) => land(s, formula('more', 'twice + 1')), names: ['column more on stops'] },
  'a summary of the rows that a pick on the column leaves': {
    picked: true, missing: 'column "twice" on table "stops"', first: columnOn('twice', 'minutes * 2', 'stops'), names: ['table by_zone on by_zone'],
    second: async (s) => { await pick(s, 'twice'); return land(s, cut('by_zone', 'minutes')); },
  },
  'a column brought over from the other table': { missing: 'column "wide" on table "zones"', first: columnOn('wide', 'size * 2', 'zones'), second: (s) => run(s, 'over', { def: { builtin: 'bringOver', table: 'stops', from: 'zones', columns: ['wide'] } }), names: ['column zone_wide on stops'] },
  'a rollup that sums the column': {
    missing: 'column "twice" on table "stops"', first: columnOn('twice', 'minutes * 2', 'stops'), names: ['column pull on zones'],
    second: (s) => run(s, 'up', { table: 'zones', def: { builtin: 'rollup', table: 'zones', from: 'stops', by: 'zone', measures: [{ as: 'pull', expr: { op: 'sum', args: [{ col: 'twice' }] } }] } }),
  },
  'a rollup of the rows that the column chooses': {
    missing: 'column "twice" on table "stops"', first: columnOn('twice', 'minutes * 2', 'stops'), names: ['column pull on zones'],
    second: (s) => run(s, 'up', { table: 'zones', def: { builtin: 'rollup', table: 'zones', from: 'stops', by: 'zone', where: { op: 'gt', args: [{ col: 'twice' }, { lit: 5 }] }, measures: [{ as: 'pull', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } }),
  },
  'a rollup of the rows that a pick on the column leaves': {
    picked: true, missing: 'column "twice" on table "stops"', first: columnOn('twice', 'minutes * 2', 'stops'), names: ['column pull on zones'],
    second: async (s) => {
      await pick(s, 'twice');
      return run(s, 'up', { table: 'zones', def: { builtin: 'rollup', table: 'zones', from: 'stops', by: 'zone', measures: [{ as: 'pull', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } });
    },
  },
  'code over a table that had the column': { code: ' over table "stops"', missing: 'column "twice" on table "stops"', first: columnOn('twice', 'minutes * 2', 'stops'), second: (s) => run(s, 'reader'), names: ['column seen on stops'] },
  'code that reads a table beside its own, which had the column': { code: ', which also reads table "stops"', missing: 'column "twice" on table "stops"', first: columnOn('twice', 'minutes * 2', 'stops'), second: (s) => run(s, 'beside', { table: 'zones' }), names: ['column seen on zones'] },
};
const DECLARED = {
  reader: seeing((rows) => rows.map((row) => Number(row['twice']) + 1)),
  beside: seeing((rows, { stops }) => rows.map((_, at) => Number(stops![at]?.['twice'])), { table: 'zones', reads: ['stops'] }),
};
const spell = (names: readonly { readonly kind: string; readonly name: string; readonly table: string }[]): string[] => names.map(({ kind, name, table }) => `${kind} ${name} on ${table}`);
/** What the second act of a pair is said to have run over, and what follows from it. */
const saysOf = ({ missing, names, code, picked }: Pair, because: string): string => {
  const [, kind, name, table] = /^(\w+) (\w+) on (\w+)$/.exec(names[0]!)!;
  const read = code === undefined
    ? ` ${picked ? 'under a pick on' : 'over'} ${missing}, which commit ${because} landed and which is not here: `
    : `${code}, where commit ${because} had landed column "twice", which is not here: its answer may depend on it, so `;
  return `${read}${kind} "${name}"${kind === 'table' ? '' : ` on table "${table}"`} is not here either`;
};

describe('an act that reads what is not here', () => {
  it.each(Object.entries(PAIRS))('is not made either, and says because of which act: %s', async (_, pair) => {
    const { first, second, names } = pair;
    const live = open(DECLARED);
    const [because, at] = [await first(live, true), await second(live)];
    const opened = await open(DECLARED).replay(log(live));
    expect(opened).toMatchObject({ ok: true, reran: 0, filed: 0 });
    const entry = opened.ok ? opened.notMade!.at(-1)! : undefined;
    expect(entry).toMatchObject({ commitId: at, reason: 'reads-not-made', because });
    expect(spell(entry!.names)).toEqual(names);
    expect(entry!.words).toBe(`commit ${at} ran analysis "${entry!.analysisId}"${saysOf(pair, because)}`);
  });

  it.each(Object.entries(PAIRS))('files a gap where the act before it failed: %s', async (_, pair) => {
    const live = open(DECLARED);
    const [because, at] = [await pair.first(live, false), await pair.second(live)];
    const again = open(DECLARED);
    const opened = await again.replay(log(live));
    expect(opened).toMatchObject({ ok: true, reran: 0, filed: 2 });
    expect('notMade' in opened).toBe(false);
    expect(again.gaps()).toMatchObject([{ code: 'needs-analysis-kind', target: 'K' }, { code: 'needs-column', op: 'replay', detail: expect.stringContaining(`commit ${at} ran analysis `) as unknown as string }]);
    expect(again.gaps()[1]!.detail).toContain(saysOf(pair, because));
  });

  it.each<[string, (session: InteractionSession) => Promise<string>, string, string]>([
    ['a summary of its own table', (s) => land(s, cut('by_zone', 'minutes')), 'total', 'by_zone'],
    ['a rollup of the table beside its own', (s) => run(s, 'pull', { table: 'zones', def: { builtin: 'rollup', table: 'zones', from: 'stops', by: 'zone', measures: [{ as: 'pull', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } }), 'pull', 'zones'],
  ])('is not made either where the missing column says which cells hold a value: %s', async (_, second, name, table) => {
    // the column that tells is one that an act lands (`AbsenceDecl`)
    const def = [
      { state: seeing((rows) => rows.map(({ minutes }) => (Number(minutes) >= 40 ? 'present' : 'unknown'))) },
      { data: { ...defOf().data, stops: { ...defOf().data['stops']!, absence: { field: 'seen', states: ['present', 'unknown'], governs: ['minutes'] } } } },
    ] as const;
    const live = open(...def);
    const because = await run(live, 'state', { input: other('stops') });
    const at = await second(live);
    expect(((await column(live, name, table)) as unknown[]).slice(0, 2)).toEqual([null, 10]);
    const again = open(...def);
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 0, filed: 0, notMade: [{ commitId: because }, { commitId: at, because, words: expect.stringContaining('over column "seen" on table "stops"') as unknown as string }] });
  });

  it('is made where it reads something else, or something that was there before', async () => {
    const live = open(DECLARED);
    const first = await land(live, TWICE);
    await land(live, formula('half', 'minutes / 2'), { input: other('stops') });
    await pick(live, 'twice');
    await land(live, formula('more', 'twice + 1'));
    await land(live, cut('by_zone', 'minutes'));
    const again = open(DECLARED);
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 3, filed: 0, notMade: [{ names: [{ name: 'half' }] }] });
    expect([await column(again, 'more'), await column(again, 'total', 'by_zone')]).toEqual([[5, 9, 13], [2, 10]]);
    // a columns act reads its table whole, so a pick on the missing column is no reason to leave it out
    const second = open(DECLARED);
    await second.replay(JSON.stringify([]));
    await land(second, TWICE, { input: other('stops') });
    await pick(second, 'twice');
    await land(second, formula('half', 'minutes / 2'));
    expect(first).toBeDefined();
    expect(await open(DECLARED).replay(log(second))).toMatchObject({ ok: true, reran: 1, filed: 0, notMade: [{ names: [{ name: 'twice' }] }] });
  });

  // a cell of `minutes` and `wide`, picked on the stops
  it.each<[string, readonly Row[], boolean, unknown]>([
    ['is made under a pick that never chose its rows, as its table has only the missing one of the two columns', ZONES, true, [1, 2, 3]],
    ['is not made under one that did, as its table has them both', ZONES.map((row, at) => ({ ...row, minutes: at * 3 })), false, [1, 2]],
  ])('%s', async (_, zones, made, live) => {
    const rest: Partial<DashboardDef> = { data: { ...defOf().data, zones: { rows: zones, key: 'id' } }, capabilities: [{ viewId: 'sheet', canProbe: true, encodings: ['cell'] }] };
    const session = open({}, rest);
    await land(session, formula('wide', 'minutes * 1'));
    const missing = await land(session, formula('wide', 'size * 1', 'zones'), { input: other('zones') });
    expect(await session.dispatch({ verb: 'select', viewId: 'sheet', fields: ['minutes', 'wide'], values: [[0, 3], [0, 25]], cause } as never)).toMatchObject({ ok: true });
    const at = await land(session, cut('sizes', 'size', 'zones', 'id'));
    expect(await column(session, 'total', 'sizes')).toEqual(live);
    const again = open({}, rest);
    const opened = await again.replay(log(session));
    expect(opened).toMatchObject({ ok: true, filed: 0, reran: made ? 2 : 1 });
    expect(opened.ok && opened.notMade!.map(({ commitId }) => commitId)).toEqual(made ? [missing] : [missing, at]);
    if (made) expect(await column(again, 'total', 'sizes')).toEqual(live);
  });

  it('is made under the pick of a layer on another table: that one reaches its own table only, whatever its column is called', async () => {
    const rest = {
      actors: { sheet: { actor: 'user' }, net: { actor: 'user' } },
      encodings: [{ viewId: 'net', chartKind: 'network', channels: ['x'], layers: [{ layerId: 'zones', table: 'zones', chartKind: 'bar', channels: ['x'], initial: {} }] }],
    } as unknown as Partial<DashboardDef>;
    const live = open({}, rest);
    const missing = await land(live, formula('size', 'minutes * 1'), { input: other('stops') });
    expect(await live.dispatch({ verb: 'filter', viewId: layerAddress('net', 'zones'), field: 'size', range: [0, 1], cause })).toMatchObject({ ok: true });
    await land(live, cut('by_zone', 'minutes'));
    const again = open({}, rest);
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 1, filed: 0, notMade: [{ commitId: missing }] });
    for (const session of [live, again]) expect(await column(session, 'total', 'by_zone')).toEqual([2, 10]);
  });

  it('is not made under a pick on it where no engine can say whether that pick chose its rows', async () => {
    const live = open();
    const because = await land(live, TWICE, { input: other('stops') });
    await pick(live, 'twice');
    const at = await land(live, cut('by_zone', 'minutes'));
    const real = memoryProvider(STOPS.map((row) => ({ ...row })), { tableName: 'stops' });
    const again = open({}, {}, { providers: { stops: { ...real, columns: async () => reject('server', 'columns', 'no-backend-connection', 'not today') } } });
    const opened = await again.replay(log(live));
    expect(opened).toMatchObject({ ok: true, reran: 0, filed: 0 });
    expect(opened.ok && opened.notMade!.map(({ commitId, because: of }) => [commitId, of])).toEqual([[because, undefined], [at, because]]);
  });

  it('passes it on: whoever reads that one is not made either, and the reason stays what it was', async () => {
    const live = open();
    const one = await land(live, TWICE, { input: other('stops') });
    const two = await land(live, formula('more', 'twice + 1'));
    const three = await land(live, cut('by_zone', 'more'));
    const four = await land(live, formula('share', 'total / 2', 'by_zone'));
    const again = open();
    const opened = await again.replay(log(live));
    expect(opened).toMatchObject({ ok: true, reran: 0, filed: 0 });
    expect(opened.ok && opened.notMade!.map(({ commitId, because, reason }) => [commitId, because, reason])).toEqual([[one, undefined, 'rows-given'], [two, one, 'reads-not-made'], [three, two, 'reads-not-made'], [four, three, 'reads-not-made']]);
    expect(again.tablesAt()).toEqual(Object.keys(ROWS));
  });

  describe('a table that is not here', () => {
    /** The table of the first act: one it cuts, or a declared one it fills. */
    const TABLES: Record<'cut' | 'filled', { readonly name: string; readonly def: Parameters<typeof open>; readonly first: (session: InteractionSession) => Promise<string> }> = {
      cut: { name: 'by_id', def: [], first: (s) => land(s, cut('by_id', 'minutes', 'stops', 'id'), { input: other('stops') }) },
      filled: {
        name: 'made', def: [{ fill: aggregateAnalysis({ ...cut('ignored', 'minutes', 'stops', 'id') }) }, { data: { ...defOf().data, made: { columns: { id: {}, total: {} }, key: 'id', filledBy: 'fill' } }, relations: [{ from: { table: 'stops', column: 'id' }, to: { table: 'made', column: 'id' } }] }],
        first: (s) => run(s, 'fill', { input: other('stops') }),
      },
    };
    /** The second act: what it runs over which table, and the column it lands there or elsewhere. */
    const READERS: Record<string, (name: string) => { readonly def: BuiltinAnalysisDecl; readonly table: string; readonly lands: readonly [column: string, table: string, values: readonly number[]] }> = {
      'runs over it': (name) => ({ def: formula('half', 'total / 2', name), table: name, lands: ['half', name, [10, 20, 30]] }),
      'lands on it': (name) => ({ def: formula('half', 'minutes / 2', name), table: 'stops', lands: ['half', name, [1, 2, 3]] }),
      'reads it beside its own': (name) => ({ def: { builtin: 'bringOver', table: 'stops', from: name, columns: ['total'] }, table: 'stops', lands: ['id_total', 'stops', [20, 40, 60]] }),
    };
    it.each([
      ['cut', 'runs over it'],
      ['cut', 'lands on it'],
      ['filled', 'runs over it'],
      ['filled', 'lands on it'],
      ['filled', 'reads it beside its own'], // no relation can name a table that an act cuts
    ] as const)('that an act %s takes with it an act that %s', async (kind, how) => {
      const { name, def, first } = TABLES[kind];
      const { lands: [landed, on, values], ...second } = READERS[how]!(name);
      const live = open(...def);
      const because = await first(live);
      const at = await run(live, 'second', second);
      expect(await column(live, landed, on)).toEqual(values);
      const opened = await open(...def).replay(log(live));
      expect(opened).toMatchObject({ ok: true, reran: 0, filed: 0, notMade: [{ commitId: because }, { commitId: at, because, names: [{ kind: 'column', name: landed, table: on }], words: expect.stringContaining(`${how === 'runs over it' ? 'over' : 'with'} table "${name}", which commit ${because} landed and which is not here`) }] });
    });

    it('is a gap of its own kind where the act that made it failed', async () => {
      const def = TABLES.filled.def;
      const live = open(...def);
      await run(live, 'fill');
      const at = await run(live, 'half', { def: formula('half', 'total / 2', 'made'), table: 'made' });
      // this dashboard declares the table with other columns, so the rows of that act are not its rows
      const again = open(def[0], { data: { ...defOf().data, made: { columns: { x: {}, y: {} }, key: 'x', filledBy: 'fill' } } });
      expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 1, filed: 2 });
      expect(again.gaps().map(({ code, target }) => [code, target])).toEqual([['derive-invalid', 'made'], ['needs-backend-data', 'half']]);
      expect(again.gaps()[1]!.detail).toContain(`commit ${at} ran analysis "half" over table "made"`);
    });
  });
});

describe('an act that could not be made again leaves its name empty, and no older column takes its place', () => {
  type Broken = readonly [code: string, words: string, there: () => InteractionSession, options: Omit<DeclareAnalysisOptions, 'cause'>];
  const notToday = (op: 'evaluate' | 'materializeColumn') => reject('server', op, 'no-backend-connection', 'not today');
  /** A dashboard whose engine refuses once when it is asked to read, or to write a column: the second time, or the one named. */
  const refusing = (what: 'evaluate' | 'materializeColumn', analyses: Record<string, AnalysisSlot> = {}, nth = 2, rest: Partial<DashboardDef> = {}) => (): InteractionSession => {
    const real = memoryProvider(STOPS.map((row) => ({ ...row })), { tableName: 'stops' });
    let asked = 0;
    const refused = (op: typeof what): boolean => op === what && (asked += 1) === nth;
    const provider: DataProvider = {
      ...real,
      evaluate: async (...args) => (refused('evaluate') ? notToday('evaluate') : real.evaluate(...args)),
      materializeColumn: async (...args) => (refused('materializeColumn') ? notToday('materializeColumn') : real.materializeColumn(...args)),
    };
    return open(analyses, rest, { providers: { stops: provider } });
  };
  const code = (values: unknown[], name = 'twice'): AnalysisModule => ({
    ...formulaAnalysis({ expression: 'minutes * 9', name, table: 'stops' }),
    run: async () => ({ result: { ok: true, output: { as: 'columns', table: 'stops', columns: { [name]: { type: 'int' } } } }, snapshot: { sharedState: { [name]: values } } }),
  }) as unknown as AnalysisModule;
  const K = formulaAnalysis({ expression: 'minutes * 9', name: 'twice', table: 'stops' });

  const BROKEN: Record<string, Broken> = {
    'its code is not here': ['needs-analysis-kind', 'which this session does not declare', () => open(), { def: K }],
    'its code throws': ['effect-failed', 'but re-running it threw: not today', () => open({ K: { ...K, run: async () => { throw new Error('not today'); } } }), { def: K }],
    'its rows cannot be read': ['needs-backend-data', 'but its input could not be read back: not today', refusing('evaluate'), { def: { ...TWICE, expression: 'minutes * 9' } }],
    'there is no honest answer': ['guard-failed', 'found no honest answer on this data', () => open({ K: { ...K, run: async () => ({ result: { ok: false, reason: 'degenerate-fit', n: 0, fitDegenerate: true } }) } as unknown as AnalysisModule }), { def: K }],
    'it answers with other columns': ['guard-failed', 'says that it computed column "twice" on table "stops", but re-running it computes none of that name: its code is not the code that ran there', () => open({ K: formulaAnalysis({ expression: 'minutes * 9', name: 'nine', table: 'stops' }) }), { def: K }],
    'it answers with no column at all': ['guard-failed', 'but re-running it produced a scalar', () => open({ K: { ...correlationAnalysis({ id: 'K', x: 'minutes', y: 'minutes' }), def: { ...K.def } } as unknown as AnalysisModule }), { def: K }],
    'its column is refused': ['guard-failed', 'produced no values for column "twice"', () => open({ K: { ...code([]), run: async () => ({ result: { ok: true, output: { as: 'columns', table: 'stops', columns: { twice: { type: 'int' } } } }, snapshot: { sharedState: {} } }) } as unknown as AnalysisModule }), { def: K }],
    'the engine refuses its column': ['needs-backend-data', 'not today', refusing('materializeColumn'), { def: { ...TWICE, expression: 'minutes * 9' } }],
  };

  it.each(Object.entries(BROKEN))('%s', async (_, [codeOfGap, words, there, options]) => {
    const live = open();
    const first = await land(live, TWICE);
    const second = await run(live, 'K', options);
    const third = await land(live, formula('more', 'twice + 1'));
    expect(await column(live, 'more')).toEqual([19, 37, 55]);

    const again = there();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, filed: 2 });
    expect(again.gaps()).toMatchObject([
      { code: codeOfGap, op: 'replay', detail: expect.stringContaining(words) as unknown as string },
      { code: 'needs-column', op: 'replay', target: 'more', detail: `commit ${third} ran analysis "more" over column "twice" on table "stops", which commit ${second} landed and which is not here: column "more" on table "stops" is not here either` },
    ]);
    expect([await column(again, 'twice'), await column(again, 'more')]).toEqual([none('twice'), none('more')]);
    again.seek(first);
    expect(await column(again, 'twice')).toEqual([4, 8, 12]);
  });

  it.each<[string, string, (wire: string) => string, Partial<DashboardDef>]>([
    ['cannot be placed again, as a table has no key here', 'but its values could not be placed again', (wire) => wire, { data: { ...defOf().data, fares: { rows: FARES.map((row) => ({ ...row })) } } }],
    ['land on another table here than the log says', 'its record says its values landed on table "roads"; re-running it lands them on table "stops"', (wire) => wire.replace('"landsOn":"stops"', '"landsOn":"roads"'), {}],
  ])('its values %s', async (_, words, wire, rest) => {
    const live = open();
    await land(live, TWICE);
    // computed over the fares, and written on the stops by key
    const second = await run(live, 'K', { def: formula('twice', 'price * 2'), table: 'fares' });
    expect(await column(live, 'twice')).toEqual([14, 16, 18]);
    const third = await land(live, formula('more', 'minutes + twice'));
    const again = open({}, rest);
    expect(await again.replay(wire(log(live)))).toMatchObject({ ok: true, reran: 1, filed: 2 });
    expect(again.gaps()).toMatchObject([{ code: 'guard-failed', detail: expect.stringContaining(words) as unknown as string }, { code: 'needs-column', detail: expect.stringContaining(`commit ${third} ran analysis "more" over column "twice" on table "stops", which commit ${second} landed`) as unknown as string }]);
    expect(await column(again, 'twice')).toBe(none('twice'));
  });

  it('a table it cut is refused here: no older table of that name takes its place either', async () => {
    const live = open();
    const first = await land(live, cut('by_zone', 'minutes'));
    await run(live, 'again', { def: { ...cut('by_zone', 'minutes', 'stops', 'id') } });
    const third = await land(live, formula('half', 'total / 2', 'by_zone'));
    // the second commit has an id that no slot can carry
    const [, second] = live.log.records;
    const wire = log(live).replaceAll(`"${second!.id}"`, '"s@2"');
    const again = open();
    const opened = await again.replay(wire);
    expect(opened).toMatchObject({ ok: true, filed: 2 });
    expect(again.gaps().map(({ code }) => code)).toEqual(['guard-failed', 'needs-backend-data']);
    expect(again.gaps()[1]!.detail).toContain(`commit ${third} ran analysis "half" over table "by_zone"`);
    expect(again.tablesAt()).toEqual(Object.keys(ROWS));
    again.seek(first);
    expect(await column(again, 'total', 'by_zone')).toEqual([2, 10]);
  });

  it('an older commit of code does not say what it landed: nobody can tell that it is missing', async () => {
    const live = open();
    await land(live, TWICE);
    const second = await run(live, 'K', { def: K });
    await land(live, formula('more', 'twice + 1'));
    const again = open();
    expect(await again.replay(log(live).replace(',"lands":["twice"]', ''))).toMatchObject({ ok: true, filed: 1 });
    expect(await column(again, 'more')).toEqual([5, 9, 13]);
    expect(again.gaps()[0]!.detail).toContain(`commit ${second} ran analysis "K"`);
  });

  describe('in a log of 11.7.0 or before, whose commits of code do not say what they landed', () => {
    /** The log as that version wrote it. */
    const older = (session: InteractionSession): string => {
      const wire = log(session).replaceAll(/,"lands":\[[^\]]*\]/g, '');
      expect(wire).not.toContain('"lands"');
      return wire;
    };

    it('code that is here says it by its answer: the column that the engine refuses is missing, and not the older one', async () => {
      const live = open({ K });
      const first = await land(live, TWICE);
      const second = await run(live, 'K');
      const third = await land(live, formula('more', 'twice + 1'));
      const again = refusing('materializeColumn', { K })();
      expect(await again.replay(older(live))).toMatchObject({ ok: true, filed: 2 });
      expect(again.gaps()).toMatchObject([{ code: 'needs-backend-data', detail: expect.stringContaining('not today') as unknown as string }, { code: 'needs-column', detail: expect.stringContaining(`commit ${third} ran analysis "more" over column "twice" on table "stops", which commit ${second} landed`) as unknown as string }]);
      expect(await column(again, 'twice')).toBe(none('twice'));
      again.seek(first);
      expect(await column(again, 'twice')).toEqual([4, 8, 12]);
    });

    /** What the code lands: the next number, or something that it can only say of the missing column. */
    const next = (rows: readonly Row[]): unknown => rows.map((row) => Number(row['minutes']) + 1);
    const long = (rows: readonly Row[]): unknown => rows.map((row) => (row['twice'] as { toFixed: () => string }).toFixed().length);
    const MADE: Partial<DashboardDef> = { data: { ...defOf().data, made: { columns: { id: {}, minutes: {} }, filledBy: 'code' } } };

    it.each<[string, AnalysisSlot, string, string, Partial<DashboardDef>]>([
      ['lands a column', seeing(next), 'seen', 'stops', {}],
      ['fills a table', filling((rows) => rows.slice(1)), 'minutes', 'made', MADE],
    ])('code beside a column whose act fails is made again as that version did: it %s', async (_, code, name, table, rest) => {
      const live = open({ code }, rest);
      await land(live, TWICE);
      await run(live, 'code');
      const again = refusing('materializeColumn', { code }, 1, rest)();
      expect(await again.replay(older(live))).toMatchObject({ ok: true, reran: 2, filed: 1 });
      expect(again.gaps()).toMatchObject([{ code: 'needs-backend-data', target: 'twice' }]);
      expect(await column(again, 'twice')).toBe(none('twice'));
      expect(await column(again, name, table)).toEqual(await column(live, name, table));
      // …and this version says more: its log is not made again beside that column
      const now = refusing('materializeColumn', { code }, 1, rest)();
      expect(await now.replay(log(live))).toMatchObject({ ok: true, filed: 2 });
      expect(now.gaps()[1]!.detail).toContain('its answer may depend on it');
      expect(await now.viewQuery({ table, columns: [name] })).toMatchObject({ ok: false });
    });

    it.each<[string, Look, string]>([
      ['it has its names from its answer, which is not landed', next, 'column "seen" on table "stops" is not here either'],
      ['it throws where that column is not: nobody can say what it landed', long, 'what it landed is not here either'],
    ])('…unless it says that it reads that column: %s', async (_, look, words) => {
      const code = seeing(look, { inputs: ['twice'] });
      const live = open({ code });
      const first = await land(live, TWICE);
      const second = await run(live, 'code');
      const again = refusing('materializeColumn', { code }, 1)();
      expect(await again.replay(older(live))).toMatchObject({ ok: true, filed: 2 });
      expect(again.gaps()).toMatchObject([{ code: 'needs-backend-data', target: 'twice' }, { code: 'needs-column', target: 'code', detail: `commit ${second} ran analysis "code" over table "stops", where commit ${first} had landed column "twice", which is not here: its answer may depend on it, so ${words}` }]);
      expect(await column(again, 'seen')).toBe(none('seen'));
    });
  });
});

/**
 * Nobody holds code to what it says that it reads (`AnalysisDef.inputs`), and nobody sees what it reads. So no code is made
 * again over a table with a missing column. Some of it would have answered as it did, and is missing all the same: that is the price.
 */
describe('code over a table with a column that is not here', () => {
  const given = (session: InteractionSession): Promise<string> => land(session, TWICE, { input: other('stops') });
  /** One session: an act, and code after it. The code's answer live and opened again, and what the opening says. */
  async function after(before: (session: InteractionSession) => Promise<string>, look: Look, options: Parameters<typeof seeing>[1] = {}) {
    const table = options.table ?? 'stops';
    const def = { code: seeing(look, options) };
    const live = open(def);
    const because = await before(live);
    const at = await run(live, 'code', { table });
    const again = open(def);
    const opened = await again.replay(log(live));
    if (!opened.ok) throw new Error('the log does not open');
    return { because, at, live: await column(live, 'seen', table), again: await column(again, 'seen', table), notMade: opened.notMade ?? [], gaps: again.gaps() };
  }

  it.each<[string, Look, Parameters<typeof seeing>[1]]>([
    ['reads it, and says that it reads nothing', (rows) => rows.map((row) => Number(row['twice']) + 1), {}],
    ['reads it on one row, and says that it reads another column', (rows) => rows.map((row, at) => (at === 2 ? row['twice'] : 0)), { inputs: ['minutes'] }],
    ['writes its rows out whole', (rows) => rows.map((row) => JSON.stringify(row)), {}],
    ['looks which columns there are', (rows) => rows.map((row) => Object.keys(row).join()), {}],
    ['reads it on the table beside its own', (rows, { stops }) => rows.map(() => stops!.reduce((sum, row) => sum + Number(row['twice']), 0)), { table: 'zones', reads: ['stops'] }],
    ['reads something else', (rows) => rows.map((row) => Number(row['minutes']) + 1), { inputs: ['minutes'] }],
    ['reads something else on the table beside its own', (rows, { stops }) => rows.map(() => stops!.length), { table: 'zones', reads: ['stops'] }],
  ])('is not made again, and says because of which act: it %s', async (_, look, options) => {
    let runs = 0;
    const { because, live, again, notMade, gaps } = await after(given, (rows, related) => { runs += 1; return look(rows, related); }, options);
    expect([live, runs]).toEqual([expect.any(Array), 1]); // it ran in the live session, and not to throw its answer away
    const table = options?.table ?? 'stops';
    expect([again, gaps]).toEqual([none('seen', table), []]);
    expect(notMade).toMatchObject([
      { analysisId: 'twice', reason: 'rows-given' },
      { analysisId: 'code', reason: 'reads-not-made', because, names: [{ kind: 'column', name: 'seen', table }], words: expect.stringContaining(`${table === 'stops' ? ' over' : ', which also reads'} table "stops", where commit ${because} had landed column "twice"`) as unknown as string },
    ]);
  });

  it.each<[string, AnalysisSlot, string]>([
    ['its own table', filling((rows) => rows.filter((row) => Number(row['minutes']) > 2)), 'stops'],
    ['the table beside its own', filling((_, { stops }) => stops!.slice(1), ['stops']), 'zones'],
  ])('is not made again where it fills a table with the very rows it was handed, of %s: that table is missing, and not one column of it', async (_, code, table) => {
    const there = () => open({ code }, { data: { ...defOf().data, made: { columns: { id: {}, minutes: {}, twice: {} }, filledBy: 'code' } } });
    const live = there();
    const because = await given(live);
    const at = await run(live, 'code', { table });
    expect(live.log.records[1]!.value).toEqual({ id: 'code', table, lands: [] });
    expect(await column(live, 'twice', 'made')).toEqual([80, 120]);
    const again = there();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 0, filed: 0, notMade: [{ commitId: because }, { commitId: at, because, names: [{ kind: 'table', name: 'made', table: 'made' }] }] });
    expect(await again.viewQuery({ table: 'made' })).toMatchObject({ ok: false });
  });

  it.each<[string, (session: InteractionSession) => Promise<string>]>([
    ['the missing column stands on another table', (s) => land(s, formula('wide', 'size * 2', 'zones'), { input: other('zones') })],
    ['a later act landed that column anew', async (s) => { const because = await given(s); await land(s, TWICE); return because; }],
    ['it stands on another path', async (s) => {
      const start = await land(s, formula('half', 'minutes / 2'));
      const because = await given(s);
      s.seek(start);
      return because;
    }],
  ])('is made again, over rows as plain as they were, where %s', async (_, before) => {
    const plain: Look = (rows) => rows.map((row) => { if (Object.getPrototypeOf(row) !== Object.prototype) throw new Error('not a plain object'); return JSON.stringify(row); });
    const { because, live, again, notMade, gaps } = await after(before, plain);
    expect(again).toEqual(live);
    expect([notMade.map(({ commitId }) => commitId), gaps]).toEqual([[because], []]);
  });

  it('keeps a saved history open, where its code accepts plain objects only', async () => {
    const identity = { stream: 'steps', generation: 'one', dataRevision: 'rows' };
    const def = { code: seeing((rows) => rows.map((row) => { if (Object.getPrototypeOf(row) !== Object.prototype) throw new Error('not a plain object'); return row['minutes']; })) };
    const history = openOrderedHistory(open(def), identity);
    await run(history.session, 'code');
    await given(history.session);
    await run(history.session, 'code');
    const saved = await history.checkpoint();
    const again = await restoreOrderedHistory(() => open(def), identity, saved.body, saved.sha256);
    expect(again.notMade!.map(({ analysisId, reason }) => [analysisId, reason])).toEqual([['twice', 'rows-given'], ['code', 'reads-not-made']]);
    expect(await column(again.session, 'seen')).toBe(none('seen'));
    again.session.seek(again.session.log.records[0]!.id);
    expect(await column(again.session, 'seen')).toEqual([2, 4, 6]);
  });

  it('is a gap of its own where the act of that column failed', async () => {
    const failing = (session: InteractionSession): Promise<string> => run(session, 'K', { def: formulaAnalysis({ expression: 'minutes * 2', name: 'twice', table: 'stops' }) });
    const { because, at, again, notMade, gaps } = await after(failing, (rows) => rows.map((row) => Number(row['twice'])));
    expect([again, notMade]).toEqual([none('seen'), []]);
    expect(gaps).toMatchObject([
      { code: 'needs-analysis-kind', target: 'K' },
      { code: 'needs-column', target: 'code', detail: `commit ${at} ran analysis "code" over table "stops", where commit ${because} had landed column "twice", which is not here: its answer may depend on it, so column "seen" on table "stops" is not here either` },
    ]);
  });

  it.each<[string, readonly string[], 'twice' | 'thrice']>([
    ['the one that it says it reads', ['thrice'], 'thrice'],
    ['else the one that landed first', [], 'twice'],
  ])('names one missing column of two: %s', async (_, inputs, named) => {
    const def = { code: seeing((rows) => rows.map((row) => Number(row['thrice']) + Number(row['twice'])), { inputs }) };
    const live = open(def);
    const because = { twice: await given(live), thrice: await land(live, formula('thrice', 'minutes * 3'), { input: other('stops') }) };
    await run(live, 'code');
    expect(await open(def).replay(log(live))).toMatchObject({ ok: true, filed: 0, notMade: [{}, {}, { because: because[named], words: expect.stringContaining(`where commit ${because[named]} had landed column "${named}"`) as unknown as string }] });
  });

  // a known limit: what the page runs is the page's own act, and the library does not stop it
  it('that the page runs itself after an opening gets the rows as they are, and is missing with them after the next one', async () => {
    const def = { code: seeing((rows) => rows.map((row) => Number(row['twice'] ?? 0) + 1)) };
    const live = open(def);
    await given(live);
    await run(live, 'code');
    const again = open(def);
    await again.replay(log(live));
    await run(again, 'code');
    expect([await column(live, 'seen'), await column(again, 'seen')]).toEqual([[41, 81, 121], [1, 1, 1]]);
    // …while with the missing column run first it is what it was
    await land(again, TWICE, { input: other('stops') });
    const last = await run(again, 'code');
    expect(await column(again, 'seen')).toEqual([41, 81, 121]);
    const third = open(def);
    const opened = await third.replay(log(again));
    expect(opened).toMatchObject({ ok: true, reran: 0, filed: 0 });
    expect(opened.ok && opened.notMade!.map(({ analysisId }) => analysisId)).toEqual(['twice', 'code', 'code', 'twice', 'code']);
    third.seek(last);
    expect(await column(third, 'seen')).toBe(none('seen'));
  });
});

/**
 * An app that keeps its own list of rows hands in the table's own, without what the steps of the session land there. The
 * commit names the columns it had (`AnalysisAct.rows`), and a replay hands over the same.
 */
describe('an act over the table\'s own rows with some of their columns', () => {
  const own = (): Row[] => STOPS.map((row) => ({ ...row }));
  const names = seeing((rows) => rows.map((row) => Object.keys(row).join()));

  it.each<[string, () => Row[], string]>([
    ['without a column that an act landed', own, 'id,zone,minutes'],
    ['without one that it does not need', () => own().map(({ zone: _, ...row }) => row), 'id,minutes'],
    ['with its cells in another order', () => own().map(({ id, zone, minutes }) => ({ minutes, zone, id, twice: Number(minutes) * 2 })), 'minutes,zone,id,twice'],
  ])('is made again over the same: %s', async (_, input, columns) => {
    const def = { code: names };
    const live = open(def);
    await land(live, TWICE);
    await run(live, 'code', { input: input() });
    expect(live.log.records[1]!.value).toMatchObject({ rows: { columns: columns.split(',') } });
    const again = open(def);
    const opened = await again.replay(log(live));
    expect(opened).toMatchObject({ ok: true, reran: 2, filed: 0 });
    expect('notMade' in opened).toBe(false);
    for (const session of [live, again]) expect(await column(session, 'seen')).toEqual([columns, columns, columns]);
  });

  it('has each row as it was, also where the first row lacks a cell that a later one has', async () => {
    const uneven = (): Row[] => own().map(({ id, zone, minutes }, at) => (at === 1 ? { id, zone, minutes } : { id, minutes }));
    const there = () => open({ code: seeing((rows) => rows.map((row) => Object.entries(row).join())) }, { data: { ...defOf().data, stops: { rows: uneven(), key: 'id' } }, relations: [] });
    const live = there();
    await land(live, TWICE);
    await run(live, 'code', { input: uneven() });
    expect(live.log.records[1]!.value).toMatchObject({ rows: { columns: ['id', 'zone', 'minutes'] } });
    const again = there();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 2, filed: 0 });
    for (const session of [live, again]) expect(await column(session, 'seen')).toEqual(['id,a,minutes,2', 'id,b,zone,s,minutes,4', 'id,c,minutes,6']);
  });

  it.each<[string, () => AnalysisSlot]>([
    ['code', () => seeing((rows) => rows.map((row) => Number(row['minutes'])))],
    ['a calculation of the library', () => formula('seen', 'minutes * 1')],
  ])('leaves a row without a key without a value, as it was: %s', async (_, analysis) => {
    const rows = (): Row[] => own().map((row, at) => (at === 1 ? { ...row, id: null } : row));
    const there = () => open({ code: analysis() }, { data: { ...defOf().data, stops: { rows: rows(), key: 'id' } } });
    const live = there();
    await run(live, 'code', { input: rows() });
    const again = there();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 1, filed: 0 });
    for (const session of [live, again]) expect(await column(session, 'seen')).toEqual([2, null, 6]);
  });

  it('is asked about the columns that its rows had, and no others', async () => {
    const twice = seeing((rows) => rows.map((row) => row['twice'] ?? 'none'));
    // the first column is not here after an opening
    const withIt: readonly Row[] = STOPS.map(({ zone: _, ...row }) => ({ ...row, twice: Number(row['minutes']) * 20 }));
    for (const [analysis, input, missing, values] of [
      [twice, own(), ['twice'], ['none', 'none', 'none']],
      [twice, withIt, ['twice', 'code'], none('seen')],
      [names, withIt, ['twice', 'code'], none('seen')],
      [formula('seen', 'minutes + 1'), withIt, ['twice'], [3, 5, 7]],
      [formula('seen', 'twice + 1'), withIt, ['twice', 'code'], none('seen')],
      [formula('seen', 'twice + 1'), own(), ['twice'], [null, null, null]],
    ] as const) {
      const def = { code: analysis as AnalysisSlot };
      const live = open(def);
      await land(live, TWICE, { input: other('stops') });
      await run(live, 'code', { input });
      const again = open(def);
      const opened = await again.replay(log(live));
      expect(opened.ok && opened.notMade!.map(({ analysisId }) => analysisId)).toEqual(missing);
      expect(await column(again, 'seen')).toEqual(values);
      if (typeof values !== 'string') expect(await column(live, 'seen')).toEqual(values);
    }
  });

  it('that a calculation of the library reads, where the rows had it not, is as empty as it was', async () => {
    const live = open();
    await land(live, TWICE);
    await land(live, formula('seen', 'twice + 1'), { input: own() });
    expect(live.log.records[1]!.value).toMatchObject({ rows: { columns: ['id', 'zone', 'minutes'] } });
    const again = open();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 2, filed: 0 });
    for (const session of [live, again]) expect(await column(session, 'seen')).toEqual([null, null, null]);
  });
});

describe('a column that never landed is not one that is missing', () => {
  /** Code that answers with these columns, and gives values to those of them that it has values for. As a test it has its result whatever lands. */
  const code = (columns: readonly string[], values: Readonly<Record<string, readonly number[]>>, kind: 'transform' | 'test' = 'transform') => defineAnalysis<unknown, ColumnsOutput>({
    id: 'H',
    kind,
    produces: 'columns',
    inputs: [],
    build: () => flowChart<Record<string, unknown>>('answer', (scope) => { for (const [name, list] of Object.entries(values)) scope.$setValue(name, list); }, 'answer').build(),
    toRunInput: () => ({}),
    readOutput: () => ({ ok: true, output: { as: 'columns', table: 'stops', columns: Object.fromEntries(columns.map((name) => [name, { type: 'int' }])) } }),
    ...(kind === 'test' ? { test: { statistic: 'made up', pValue: () => 0.01 } } : {}),
  });

  it.each<[string, AnalysisSlot, readonly string[]]>([
    ['one of two came out without values', code(['twice', 'more'], { more: [1, 2, 3] }), ['more']],
    ['a test whose only column did', code(['twice'], {}, 'test'), []],
  ])('%s: the older column of its name stays in force, live and opened again', async (_, H, lands) => {
    const live = open({ H });
    await land(live, TWICE);
    const act = await live.declareAnalysis('H', { cause });
    expect([act.gap?.detail, (act.commit!.value as { lands?: unknown }).lands]).toEqual(['analysis "H" produced no values for column "twice"', lands]);
    await land(live, formula('plus', 'twice + 1'));
    expect([await column(live, 'twice'), await column(live, 'plus')]).toEqual([[4, 8, 12], [5, 9, 13]]);
    // the older log says no names, and the answer of its code says the same
    for (const wire of [log(live), log(live).replaceAll(/,"lands":\[[^\]]*\]/g, '')]) {
      const again = open({ H });
      expect(await again.replay(wire)).toMatchObject({ ok: true, reran: 3, filed: 1 });
      expect(again.gaps()).toMatchObject([{ code: 'guard-failed', op: 'replay', detail: 'analysis "H" produced no values for column "twice"' }]);
      expect([await column(again, 'twice'), await column(again, 'plus')]).toEqual([[4, 8, 12], [5, 9, 13]]);
    }
  });

  it('one whose name the table itself holds is the table\'s, and the commit does not say that the act lands it', async () => {
    const H = code(['minutes', 'more'], { minutes: [7, 8, 9], more: [1, 2, 3] });
    const live = open({ H });
    const act = await live.declareAnalysis('H', { cause });
    expect([act.gap?.detail, (act.commit!.value as { lands?: unknown }).lands]).toEqual([expect.stringContaining('"minutes"'), ['more']]);
    // …so without that code just the other one is missing
    const again = open();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, filed: 1 });
    await land(again, formula('plus', 'minutes + 1'));
    expect([await column(again, 'plus'), await column(again, 'more')]).toEqual([[3, 5, 7], none('more')]);
  });
});

describe('why', () => {
  const test = (expression: string) => defineAnalysis({ ...formulaAnalysis({ expression, name: 'twice', table: 'stops' }).def, kind: 'test', test: { statistic: 'made up', pValue: () => 0.01 } });
  /** What `why` says of the column and of the test that landed it: the row of the act, or that there is no answer. */
  const asked = (session: InteractionSession): unknown[] => [session.why({ kind: 'column', column: 'twice' }), session.why({ kind: 'hypothesis', analysisId: 'T' })].map((why) => (why.ok ? why.commits[0] : why.missing));
  const both = (one: unknown): unknown[] => [one, one];
  /** A session of one step that is not a calculation, to go back to. */
  async function started(): Promise<InteractionSession> {
    const session = open({ T: test('minutes * 2') });
    await session.dispatch({ verb: 'annotate', target: '', note: 'start', cause });
    return session;
  }

  it('says that the rows were handed in, and answers with no older act once the session is opened again', async () => {
    const live = await started();
    const first = await run(live, 'T');
    expect(asked(live)).toEqual(both({ tier: 'viz', id: first, kind: 'declaring' }));
    const second = await run(live, 'T', { input: other('stops') });
    expect(asked(live)).toEqual(both({ tier: 'viz', id: second, kind: 'declaring', rows: 'given' }));

    const again = open({ T: test('minutes * 2') });
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 1, filed: 0, notMade: [{ commitId: second }] });
    expect(asked(again)).toEqual(both('no-such-target'));
    again.seek(first);
    expect(asked(again)).toEqual(both({ tier: 'viz', id: first, kind: 'declaring' }));
    // where neither stands in front of the reader, two acts made that name, and either would be a guess
    again.seek(live.log.records[0]!.id);
    expect(asked(again)).toEqual(both('no-such-target'));
  });

  it('says nothing of rows that were the table\'s own, with some of their columns', async () => {
    const live = await started();
    await land(live, formula('more', 'minutes + 1'));
    const at = await run(live, 'T', { input: STOPS.map((row) => ({ ...row })) });
    expect(live.log.records.at(-1)!.value).toMatchObject({ rows: { columns: ['id', 'zone', 'minutes'] } });
    const again = open({ T: test('minutes * 2') });
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 2, filed: 0 });
    for (const session of [live, again]) expect(asked(session)).toEqual(both({ tier: 'viz', id: at, kind: 'declaring' }));
  });

  it('of an act that is here is not changed by another act that is not', async () => {
    const live = await started();
    const first = await run(live, 'T');
    await land(live, formula('more', 'minutes + 1'), { input: other('stops') });
    const again = open({ T: test('minutes * 2') });
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 1, notMade: [{ analysisId: 'more' }] });
    expect(asked(again)).toEqual(both({ tier: 'viz', id: first, kind: 'declaring' }));
    expect(again.why({ kind: 'column', column: 'more' })).toMatchObject({ ok: false, missing: 'no-such-target' });
  });

  it('of a column that two tables have stays about the same one: the other table does not answer in its place', async () => {
    /** The act that `why` names for the column. */
    const by = (session: InteractionSession, name: string): unknown => { const why = session.why({ kind: 'column', column: name }); return why.ok ? why.commits[0]!.id : why.missing; };
    const live = await started();
    // the tables are asked in the order of the definition, and after them the cut ones in the order they were cut
    await land(live, formula('twice', 'size * 2', 'zones'));
    const twice = await land(live, TWICE, { input: other('stops') });
    const wide = await land(live, formula('wide', 'minutes * 3'));
    await land(live, formula('wide', 'size * 3', 'zones'), { input: other('zones') });
    await land(live, cut('one', 'minutes'), { input: other('stops') });
    await land(live, cut('two', 'minutes'));
    const half = await land(live, formula('half', 'total / 2', 'one'));
    await run(live, 'half of two', { def: formula('half', 'total / 2', 'two'), table: 'two' });
    expect(['twice', 'wide', 'half'].map((name) => by(live, name))).toEqual([twice, wide, half]);

    const again = open();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, reran: 4, filed: 0 });
    expect(['twice', 'wide', 'half'].map((name) => by(again, name))).toEqual(['no-such-target', wide, 'no-such-target']);
    expect([await column(again, 'twice', 'zones'), await column(again, 'half', 'two')]).toEqual([[2, 4, 6], [1, 5]]);
  });

  it('answers from another path where one act made the name, and it is here', async () => {
    const live = await started();
    const first = await run(live, 'T');
    const again = open({ T: test('minutes * 2') });
    await again.replay(log(live));
    for (const session of [live, again]) {
      session.seek(live.log.records[0]!.id);
      expect(asked(session)).toEqual(both({ tier: 'viz', id: first, kind: 'declaring' }));
    }
  });
});

describe('what a commit says of its rows and columns, read back', () => {
  it('is kept only where it is what a session writes', async () => {
    const live = open({ test: defineAnalysis({ ...formulaAnalysis({ expression: 'minutes * 2', name: 'twice', table: 'stops' }).def, kind: 'test', test: { statistic: 'made up', pValue: () => 0.01 } }) });
    const at = await run(live, 'test', { input: other('stops') });
    // a test says it beside its result
    expect(live.log.records[0]!.value).toMatchObject({ id: 'test', rows: 'given', lands: ['twice'], pValue: 0.01 });
    const again = open();
    expect(await again.replay(log(live))).toMatchObject({ ok: true, filed: 0, tests: { carried: 1 }, notMade: [{ commitId: at }] });
    // …names that are none say nothing, and a word of rows that nobody here knows says that they were not simply the table's
    for (const word of ['"taken"', 'null', '7', '{}', '{"columns":"id"}', '{"columns":["id",7]}']) {
      const odd = log(live).replace('"rows":"given"', `"rows":${word}`).replace('"lands":["twice"]', '"lands":[7]');
      expect(await open().replay(odd), word).toMatchObject({ ok: true, filed: 0, reran: 0 });
      const known = log(live).replace('"rows":"given"', `"rows":${word}`);
      expect(await open().replay(known), word).toMatchObject({ ok: true, filed: 0, reran: 0, notMade: [{ commitId: at, reason: 'rows-given' }] });
    }
  });
});
