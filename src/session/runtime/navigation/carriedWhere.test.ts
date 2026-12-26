/**
 * A CARRIED STEP HAS TWO PLACES: where it was made, and where it is to land (`../analysis/carriedStep.ts`).
 *
 * In a session that was opened again and misses a column, the question whether a step can be carried used to be asked of
 * the second place alone. So code was refused for a column that had never been among its rows, the sentence said that it
 * had been, and the way back that it named led to the step itself. What its rows had is asked where it was made.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { defineAnalysis, type ColumnsOutput } from '../../../analysis/index.js';
import type { Cause } from '../../../cause/index.js';
import type { Row } from '../../../data/index.js';
import { buildDashboard, type BuiltinAnalysisDecl, type DashboardDef } from '../../../def/index.js';
import { aggregateAnalysis } from '../../../derive/index.js';
import type { DeclareAnalysisOptions, InteractionSession } from '../../index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const STOPS: readonly Row[] = [['a', 'n', 2], ['b', 's', 4], ['c', 's', 6]].map(([id, zone, minutes]) => ({ id, zone, minutes }));
/** The rows an app hands in: with other numbers than the table's. */
const HANDED: readonly Row[] = STOPS.map((row) => ({ ...row, minutes: Number(row['minutes']) * 10 }));

/** Code that lands one column on the stops, and says that it reads nothing. */
const code = (id: string, value: (row: Row) => unknown, { name = id, table = 'stops', reads }: { readonly name?: string; readonly table?: string; readonly reads?: readonly string[] } = {}) =>
  defineAnalysis<readonly Row[], ColumnsOutput>({
    id,
    kind: 'transform',
    produces: 'columns',
    inputs: [],
    ...(reads === undefined ? {} : { reads }),
    build: () => flowChart<Record<string, unknown>>('look', (scope) => scope.$setValue(name, scope.$getArgs<{ values: unknown }>().values), 'look').build(),
    toRunInput: (rows) => ({ values: rows.map(value) }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table, columns: { [name]: { type: 'float' } } } }),
  });
/** One more than the score so far, plus the risk: code that lands the very column that it reads, among others. */
const SCORE = code('score', (row) => Number(row['score'] ?? 0) + Number(row['risk'] ?? 0) + 1);
const DEF: DashboardDef = {
  data: { stops: { rows: STOPS, key: 'id' }, zones: { rows: [{ id: 'n', size: 10 }, { id: 's', size: 20 }], key: 'id' }, made: { columns: { zone: {}, total: {} }, key: 'zone', filledBy: 'fill' } },
  relations: [{ from: { table: 'stops', column: 'zone' }, to: { table: 'zones', column: 'id' }, kind: 'many-to-one' }],
  defaultTable: 'stops',
  actors: { sheet: { actor: 'user' } },
  analyses: { score: SCORE, plus: code('plus', (row) => Number(row['minutes']) + 1), own: code('own', (row) => Number(row['minutes']) * 3, { name: 'risk' }), near: code('near', () => 1, { table: 'zones', reads: ['stops'] }), tally: code('tally', () => 1, { table: 'by_zone' }), fill: aggregateAnalysis({ name: 'ignored', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] }) },
};
const open = (): InteractionSession => buildDashboard(DEF).createSession();
const opened = async (session: InteractionSession): Promise<InteractionSession> => {
  const again = open();
  expect(await again.replay(JSON.stringify(session.log.records))).toMatchObject({ ok: true });
  return again;
};

const run = async (session: InteractionSession, id: string, options: Omit<DeclareAnalysisOptions, 'cause'> = {}): Promise<string> => {
  const act = await session.declareAnalysis(id, { ...options, cause });
  expect([act.gap?.detail, act.commit?.id], id).toEqual([undefined, expect.any(String)]);
  return act.commit!.id;
};
const land = (session: InteractionSession, def: BuiltinAnalysisDecl & { readonly name: string; readonly table: string }, input?: readonly Row[]): Promise<string> => run(session, def.name, { def, table: def.table, ...(input === undefined ? {} : { input }) });
const formula = (name: string, expression: string) => ({ builtin: 'formula', expression, name, table: 'stops' }) as const;
/** The column that no log can bring back: its rows are the app's. */
const risk = (session: InteractionSession): Promise<string> => land(session, formula('risk', 'minutes * 2'), HANDED);
const note = async (session: InteractionSession): Promise<string> => {
  const act = await session.dispatch({ verb: 'annotate', target: '', note: 'here', cause });
  return act.ok ? act.commit!.id : act.rejection.detail;
};
const pickRisk = (session: InteractionSession): Promise<unknown> => session.dispatch({ verb: 'filter', viewId: 'sheet', field: 'risk', range: [50, 1000], cause });

/** The commit that a step came over as, or why it did not. */
const bring = async (session: InteractionSession, step: string): Promise<string> => {
  const brought = await session.bringOver(step, { as: 'user' });
  return brought.ok ? 'carried' : brought.gap.detail;
};
const column = async (session: InteractionSession, name: string, table = 'stops'): Promise<unknown> => {
  const read = await session.viewQuery({ table, columns: [name] });
  return read.ok ? read.rows.map((row) => row[name]) : 'not here';
};

describe('code is carried by what its rows had where it was made', () => {
  it('once the column that it read is back, though its own is not here: nothing sends it round in a circle', async () => {
    const live = open();
    const [first, step] = [await risk(live), await run(live, 'score')];
    const again = await opened(live);
    expect(await bring(again, step)).toBe(`commit ${step} ran analysis "score" over table "stops", where commit ${first} had landed column "risk", which is not here: its answer may depend on it, so this step is not carried — run analysis "risk" here first, and then bring this step over`);
    await risk(again);
    expect(await bring(again, step)).toBe('carried');
    expect(await column(again, 'score')).toEqual(await column(live, 'score'));
  });

  it('and is not held back by a column that was landed after it, or on another path', async () => {
    const live = open();
    const start = await note(live);
    const before = await run(live, 'plus');
    const last = await risk(live);
    live.newPathAt(start, 'side');
    const beside = await run(live, 'score');
    const first = open(); // …nor is the first step of a log, which was made on nothing
    const [alone, end] = [await run(first, 'plus'), await risk(first)];
    for (const [session, place, step, name, values] of [[live, last, before, 'plus', [3, 5, 7]], [live, last, beside, 'score', [1, 1, 1]], [first, end, alone, 'plus', [3, 5, 7]]] as const) {
      const again = await opened(session);
      again.newPathAt(place, 'here');
      expect(await column(again, 'risk')).toBe('not here');
      expect(await bring(again, step), step).toBe('carried');
      expect(await column(again, name)).toEqual(values);
    }
  });

  it('and is not held back by a column that was missing when this session ran it', async () => {
    const live = open();
    const [start, last] = [await note(live), await risk(live)];
    const again = await opened(live);
    const step = await run(again, 'score');
    expect(await column(again, 'score')).toEqual([1, 1, 1]);
    again.newPathAt(last, 'here');
    expect(await bring(again, step)).toBe('carried');
    // nobody can tell that from its commit: after the next opening the column may have been among its rows
    const next = await opened(again);
    next.newPathAt(last, 'here');
    expect(await bring(next, step)).toContain(`over table "stops", where commit ${last} had landed column "risk", which is not here: its answer may depend on it`);
    next.newPathAt(start, 'before it');
    expect(await bring(next, step)).toBe('carried');
  });

  it('also where that column stood on a table that it reads beside its own', async () => {
    const live = open();
    const start = await run(live, 'near', { table: 'zones' });
    const first = await risk(live);
    const step = await run(live, 'near', { table: 'zones' });
    const again = await opened(live);
    expect(await bring(again, start)).toBe('carried');
    expect(await bring(again, step)).toBe(`commit ${step} ran analysis "near", which also reads table "stops", where commit ${first} had landed column "risk", which is not here: its answer may depend on it, so this step is not carried — run analysis "risk" here first, and then bring this step over`);
  });

  it('and there all of its columns count, also where the step was handed some columns of its own table only', async () => {
    const live = open();
    const first = await risk(live);
    const step = await run(live, 'near', { table: 'zones', input: [{ id: 'n' }, { id: 's' }] });
    expect(live.log.records.at(-1)!.value).toMatchObject({ rows: { columns: ['id'] } });
    expect(await bring(await opened(live), step)).toContain(`which also reads table "stops", where commit ${first} had landed column "risk", which is not here`);
  });

  it.each([['total', 'a measure'], ['zone', 'a group']])('the column "%s" of a table that was cut there, too: %s', async (name) => {
    const live = open();
    const start = await note(live);
    const cut = await land(live, { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] });
    const step = await run(live, 'tally', { table: 'by_zone' });
    // another path cuts a table of that name without the column, and lands it there from rows of the app
    live.newPathAt(start, 'side');
    await land(live, { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['id'], measures: [{ as: 'stops', expr: { op: 'count', args: [{ col: 'id' }] } }] });
    const last = await land(live, { builtin: 'formula', expression: 'stops * 2', name, table: 'by_zone' }, [['a', 5], ['b', 6], ['c', 7]].map(([id, stops]) => ({ id, stops })));
    const again = await opened(live);
    again.newPathAt(last, 'here');
    expect(await bring(again, step)).toBe(`commit ${step} ran analysis "tally" over table "by_zone", where commit ${cut} had landed column "${name}", which is not here: its answer may depend on it, so this step is not carried — bring commit ${cut} over first, and then bring this step over`);
    for (const one of [cut, step]) expect(await bring(again, one)).toBe('carried');
    expect(await column(again, 'tally', 'by_zone')).toEqual([1, 1]);
  });
});

describe('the way back names the act whose answer the step had', () => {
  it('an earlier run of the same code, brought over first: each step back is an earlier one', async () => {
    const live = open();
    await risk(live);
    const [one, two, three] = [await run(live, 'score'), await run(live, 'score'), await run(live, 'score')];
    const again = await opened(live);
    await risk(again);
    const after = (step: string, before: string): string => `commit ${step} ran analysis "score" over table "stops", where commit ${before} had landed column "score", which is not here: its answer may depend on it, so this step is not carried — bring commit ${before} over first, and then bring this step over`;
    expect(await bring(again, three)).toBe(after(three, two));
    expect(await bring(again, two)).toBe(after(two, one));
    for (const step of [one, two, three]) expect(await bring(again, step)).toBe('carried');
    expect(await column(again, 'score')).toEqual(await column(live, 'score'));
  });

  it('and not the act that another path misses under that name', async () => {
    const live = open();
    const start = await note(live);
    const own = await run(live, 'own');
    const [byCode, byRecord] = [await run(live, 'score'), await land(live, formula('more', 'risk + 1'))];
    const values = [await column(live, 'score'), await column(live, 'more')];
    live.newPathAt(start, 'side');
    const other = await risk(live);
    const again = await opened(live);
    again.newPathAt(other, 'here');
    expect(await bring(again, byCode)).toBe(`commit ${byCode} ran analysis "score" over table "stops", where commit ${own} had landed column "risk", which is not here: its answer may depend on it, so this step is not carried — bring commit ${own} over first, and then bring this step over`);
    expect(await bring(again, byRecord)).toBe(`commit ${byRecord} ran analysis "more" over column "risk" on table "stops", which commit ${own} landed and which is not here: this step is not carried — bring commit ${own} over first, and then bring this step over`);
    for (const step of [own, byCode, byRecord]) expect(await bring(again, step)).toBe('carried');
    expect([await column(again, 'score'), await column(again, 'more')]).toEqual(values);
  });

  it('also where only the app can run that act again', async () => {
    const live = open();
    const start = await note(live);
    const own = await run(live, 'own', { input: HANDED });
    const step = await run(live, 'score');
    const values = await column(live, 'score');
    live.newPathAt(start, 'side');
    const other = await risk(live);
    const again = await opened(live);
    again.newPathAt(other, 'here');
    expect(await bring(again, step)).toBe(`commit ${step} ran analysis "score" over table "stops", where commit ${own} had landed column "risk", which is not here: its answer may depend on it, so this step is not carried — run analysis "own" here first, and then bring this step over`);
    await run(again, 'own', { input: HANDED });
    expect(await bring(again, step)).toBe('carried');
    expect(await column(again, 'score')).toEqual(values);
  });

  it('or else the act that is missing here, and then it is run: a later one may need the step itself', async () => {
    const live = open();
    await risk(live);
    // it parts the stops by a score that nobody has landed yet, and lands that very name
    const parts = await run(live, 'parts', { def: { builtin: 'clustering', column: 'score', k: 2, outColumn: 'score', table: 'stops' }, table: 'stops' });
    const score = await run(live, 'score');
    const again = await opened(live);
    await risk(again);
    expect(await bring(again, score)).toContain(`where commit ${parts} had landed column "score", which is not here: its answer may depend on it, so this step is not carried — bring commit ${parts} over first`);
    expect(await bring(again, parts)).toBe(`commit ${parts} ran analysis "parts" over column "score" on table "stops", which commit ${score} landed and which is not here: this step is not carried — run analysis "score" here first, and then bring this step over`);
    await run(again, 'score');
    for (const step of [parts, score]) expect(await bring(again, step)).toBe('carried');
  });

  it('a table that was cut for it, too', async () => {
    const live = open();
    await risk(live);
    const cut = await land(live, { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'risk' }] } }] });
    const step = await run(live, 'half', { def: { builtin: 'formula', expression: 'total / 2', name: 'half', table: 'by_zone' }, table: 'by_zone' });
    const again = await opened(live);
    expect(await bring(again, step)).toBe(`commit ${step} ran analysis "half" over table "by_zone", which commit ${cut} landed and which is not here: this step is not carried — bring commit ${cut} over first, and then bring this step over`);
    await risk(again);
    for (const one of [cut, step]) expect(await bring(again, one)).toBe('carried');
    expect(await column(again, 'half', 'by_zone')).toEqual(await column(live, 'half', 'by_zone'));
  });

  it('or one that an act had filled for it', async () => {
    const live = open();
    const start = await note(live);
    const filled = await run(live, 'fill');
    const step = await run(live, 'half', { def: { builtin: 'formula', expression: 'total / 2', name: 'half', table: 'made' }, table: 'made' });
    const values = await column(live, 'half', 'made');
    // another path fills it from rows of the app, so it is missing there
    live.newPathAt(start, 'side');
    const other = await run(live, 'fill', { input: HANDED });
    const again = await opened(live);
    again.newPathAt(other, 'here');
    expect(await bring(again, step)).toBe(`commit ${step} ran analysis "half" over table "made", which commit ${filled} landed and which is not here: this step is not carried — bring commit ${filled} over first, and then bring this step over`);
    for (const one of [filled, step]) expect(await bring(again, one)).toBe('carried');
    expect(await column(again, 'half', 'made')).toEqual(values);
  });
});

describe('a pick in force where the step is to land', () => {
  const COUNT = { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } as const;

  it('is said to be in force here, where the step ran under none: the pick is cleared, or its column is landed again', async () => {
    const live = open();
    const step = await land(live, COUNT);
    const first = await risk(live);
    await pickRisk(live);
    expect(await bring(live, step)).toBe('carried');
    const words = `commit ${step} ran analysis "by_zone", and would read its rows here under the pick of view "sheet" on column "risk" on table "stops", which commit ${first} landed and which is not here: this step is not carried — clear that pick, or run analysis "risk" here first, and then bring this step over`;
    const [one, other] = [await opened(live), await opened(live)];
    for (const again of [one, other]) expect(await bring(again, step)).toBe(words);
    await risk(one);
    expect(await other.dispatch({ verb: 'filter', viewId: 'sheet', field: 'risk', range: null, cause })).toMatchObject({ ok: true });
    for (const again of [one, other]) expect(await bring(again, step)).toBe('carried');
    expect([await column(one, 'total', 'by_zone'), await column(other, 'total', 'by_zone')]).toEqual([[10], [2, 10]]);
  });
});

describe('a path adopted in an opened session', () => {
  it('brings the code whose rows never had the column that is missing here', async () => {
    const live = open();
    const start = await note(live);
    const last = await risk(live);
    live.newPathAt(start, 'side');
    await run(live, 'score');
    const tip = await note(live);
    for (const session of [live, await opened(live)]) {
      session.newPathAt(tip, 'there');
      session.newPathAt(last, 'here');
      expect(await session.adoptPath('there', { as: 'user' })).toMatchObject({ ok: true, applied: 2, skipped: 0 });
    }
  });

  it('says of the code that stays behind what is to come over first', async () => {
    const live = open();
    const start = await risk(live);
    const [one, two] = [await run(live, 'score'), await run(live, 'score')];
    live.newPathAt(start, 'side');
    const place = await note(live);
    const again = await opened(live);
    again.newPathAt(two, 'there');
    again.newPathAt(place, 'here');
    const report = await again.adoptPath('there', { as: 'user' });
    expect(report.ok && report.steps.map(({ skippedReason }) => skippedReason)).toEqual([expect.stringContaining('— run analysis "risk" here first'), expect.stringContaining('— run analysis "risk" here first')]);
    await risk(again);
    // the first one is on its way, so the second one reads what that one landed
    const next = await again.adoptPath('there', { as: 'user' });
    expect(next).toMatchObject({ ok: true, applied: 2, skipped: 0, steps: [{ commitId: one }, { commitId: two }] });
    expect(await column(again, 'score')).toEqual([82, 162, 242]);
  });
});
