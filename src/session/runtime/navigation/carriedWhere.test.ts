/**
 * A CARRIED STEP HAS TWO PLACES: where it was made, and where it is to land (`../analysis/carriedStep.ts`).
 *
 * What a step had is asked where it was made. A step that read what this session could not make again there is never
 * carried, whatever stands under that name by now: a column put back, or a table cut again, need not hold what it had. It
 * is run here again. A step that had everything is carried where all of it stands here too.
 */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { type ColumnsOutput } from '../../../analysis/index.js';
import { allCalculations, defineAnalysis } from '../../../calculations/index.js';
import type { Cause } from '../../../cause/index.js';
import type { Row } from '../../../data/index.js';
import { buildDashboard, type AnalysisSlot, type BuiltinAnalysisDecl, type DashboardDef } from '../../../def/index.js';
import { aggregateAnalysis } from '../../../calculations/derived/index.js';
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
const open = (): InteractionSession => buildDashboard(DEF, { analyses: allCalculations }).createSession();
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

/** Why code stays behind that had a column which no replay made again where the step was made. */
const lost = (step: string, id: string, table: string, by: string, name: string, how = ' over'): string =>
  `commit ${step} ran analysis "${id}"${how} table "${table}", where commit ${by} had landed column "${name}", which this session could not make again: its answer may depend on it, so this step is not carried — run analysis "${id}" here again, once what it reads is here`;
/** …which only the path lacks that the step is to go to. */
const absent = (step: string, id: string, table: string, by: string, name: string): string =>
  `commit ${step} ran analysis "${id}" over table "${table}", where commit ${by} had landed column "${name}", which is not here: its answer may depend on it, so this step is not carried — run analysis "${id}" here again, once what it reads is here`;

describe('code is carried by what its rows had where it was made', () => {
  it('and stays behind for a column that could not be made again there, also once one of that name is back: it is run here again', async () => {
    const live = open();
    const [first, step] = [await risk(live), await run(live, 'score')];
    const again = await opened(live);
    const words = lost(step, 'score', 'stops', first, 'risk');
    expect(await bring(again, step)).toBe(words);
    await risk(again);
    expect(await bring(again, step)).toBe(words);
    await run(again, 'score');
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
    for (const place of [last, start]) {
      next.newPathAt(place, `at ${place}`);
      expect(await bring(next, step)).toBe(lost(step, 'score', 'stops', last, 'risk'));
    }
  });

  it('also where that column stood on a table that it reads beside its own', async () => {
    const live = open();
    const start = await run(live, 'near', { table: 'zones' });
    const first = await risk(live);
    const step = await run(live, 'near', { table: 'zones' });
    const again = await opened(live);
    expect(await bring(again, start)).toBe('carried');
    expect(await bring(again, step)).toBe(lost(step, 'near', 'stops', first, 'risk', ', which also reads'));
  });

  it('and there all of its columns count, also where the step was handed some columns of its own table only', async () => {
    const live = open();
    const first = await risk(live);
    const step = await run(live, 'near', { table: 'zones', input: [{ id: 'n' }, { id: 's' }] });
    expect(live.log.records.at(-1)!.value).toMatchObject({ rows: { columns: ['id'] } });
    expect(await bring(await opened(live), step)).toBe(lost(step, 'near', 'stops', first, 'risk', ', which also reads'));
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
    expect(await bring(again, step)).toBe(absent(step, 'tally', 'by_zone', cut, name));
    for (const one of [cut, step]) expect(await bring(again, one)).toBe('carried');
    expect(await column(again, 'tally', 'by_zone')).toEqual([1, 1]);
  });
});

describe('a step that read what could not be made again where it was made', () => {
  /** Code that lands 1 where the share is high. */
  const flag = (table: string): AnalysisSlot => code('flag', (row) => (Number(row['share'] ?? 0) > 10 ? 1 : 0), { table });
  const cut = { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'risk' }] } }] } as const;
  const share = (table: string) => ({ builtin: 'formula', expression: 'total + 1', name: 'share', table }) as const;

  // a table that is made again has a place of its own for its columns, so nothing there says that the older one had more
  it.each<[string, string, (session: InteractionSession) => Promise<unknown>]>([
    ['cut', 'by_zone', async (session) => { await risk(session); await land(session, cut); }],
    ['filled', 'made', (session) => run(session, 'fill', { input: HANDED })],
  ])('stays behind once its table is %s again here, without the column that a later act had landed on it', async (_, table, make) => {
    const start = (): InteractionSession => buildDashboard({ ...DEF, analyses: { ...DEF.analyses, flag: flag(table) } }, { analyses: allCalculations }).createSession();
    const live = start();
    await note(live);
    await make(live);
    await land(live, share(table));
    const step = await run(live, 'flag', { table });
    expect(await column(live, 'flag', table)).toEqual([1, 1]);
    for (const how of ['bringOver', 'adoptPath'] as const) {
      const again = start();
      expect(await again.replay(JSON.stringify(live.log.records))).toMatchObject({ ok: true });
      again.newPathAt(step, 'there');
      again.newPathAt(live.log.records[0]!.id, 'here');
      await make(again);
      const why = how === 'bringOver' ? await bring(again, step) : await again.adoptPath('there', { as: 'user' }).then((report) => (report.ok ? report.steps.at(-1)!.skippedReason : report.gap.detail));
      expect(why, how).toContain('which this session could not make again');
      expect(why, how).toMatch(/this step is not carried — run analysis "flag" here again, once what it reads is here$/);
      expect(await column(again, 'flag', table), how).toBe('not here');
      // …and the app has it back by running the acts here again
      for (const act of [() => land(again, share(table)), () => run(again, 'flag', { table })]) await act();
      expect(await column(again, 'flag', table), how).toEqual([1, 1]);
    }
  });

  it('stays behind, and so does what read its answer, also once all that it read stands here again', async () => {
    const live = open();
    await risk(live);
    const steps = [await run(live, 'score'), await run(live, 'score'), await land(live, formula('more', 'score + 1'))];
    const again = await opened(live);
    await risk(again);
    await run(again, 'score');
    for (const step of steps) expect(await bring(again, step), step).toMatch(/which this session could not make again: .*this step is not carried — run analysis "(score|more)" here again, once what it reads is here$/);
    await run(again, 'score');
    await land(again, formula('more', 'score + 1'));
    expect([await column(again, 'score'), await column(again, 'more')]).toEqual([await column(live, 'score'), await column(live, 'more')]);
  });
});

describe('the reason names the act whose answer the step had', () => {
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
    expect(await bring(again, byCode)).toBe(absent(byCode, 'score', 'stops', own, 'risk'));
    expect(await bring(again, byRecord)).toBe(`commit ${byRecord} ran analysis "more" over column "risk" on table "stops", which commit ${own} landed and which is not here: this step is not carried — run analysis "more" here again, once what it reads is here`);
    for (const step of [own, byCode, byRecord]) expect(await bring(again, step)).toBe('carried');
    expect([await column(again, 'score'), await column(again, 'more')]).toEqual(values);
  });

  it('also where another path misses that name by an act of its own', async () => {
    const live = open();
    const start = await note(live);
    const own = await run(live, 'own', { input: HANDED });
    const step = await run(live, 'score');
    live.newPathAt(start, 'side');
    const other = await risk(live);
    const again = await opened(live);
    again.newPathAt(other, 'here');
    for (const back of [false, true]) {
      if (back) await run(again, 'own', { input: HANDED });
      expect(await bring(again, step)).toBe(lost(step, 'score', 'stops', own, 'risk'));
    }
  });

  it('or else the act that is missing here: a calculation may name a column that nobody had landed yet', async () => {
    const live = open();
    await risk(live);
    // it parts the stops by a score that nobody has landed yet, and lands that very name
    const parts = await run(live, 'parts', { def: { builtin: 'clustering', column: 'score', k: 2, outColumn: 'score', table: 'stops' }, table: 'stops' });
    const score = await run(live, 'score');
    const again = await opened(live);
    expect(await bring(again, parts)).toBe(`commit ${parts} ran analysis "parts" over column "score" on table "stops", which commit ${score} landed and which is not here: this step is not carried — run analysis "parts" here again, once what it reads is here`);
    await run(again, 'score');
    expect(await bring(again, parts)).toBe('carried');
  });

  it('a table that was cut for it, too', async () => {
    const live = open();
    await risk(live);
    const cut = await land(live, { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'risk' }] } }] });
    const step = await run(live, 'half', { def: { builtin: 'formula', expression: 'total / 2', name: 'half', table: 'by_zone' }, table: 'by_zone' });
    expect(await bring(await opened(live), step)).toBe(`commit ${step} ran analysis "half" over table "by_zone", which commit ${cut} landed and which this session could not make again: this step is not carried — run analysis "half" here again, once what it reads is here`);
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
    expect(await bring(again, step)).toBe(`commit ${step} ran analysis "half" over table "made", which commit ${filled} landed and which is not here: this step is not carried — run analysis "half" here again, once what it reads is here`);
    for (const one of [filled, step]) expect(await bring(again, one)).toBe('carried');
    expect(await column(again, 'half', 'made')).toEqual(values);
  });
});

describe('a pick in force where the step is to land', () => {
  const COUNT = { builtin: 'aggregate', name: 'by_zone', table: 'stops', ops: 1, groupBy: ['zone'], measures: [{ as: 'total', expr: { op: 'sum', args: [{ col: 'minutes' }] } }] } as const;

  it('is said to be in force here, where the step ran under none: the pick is cleared first', async () => {
    const live = open();
    const step = await land(live, COUNT);
    const first = await risk(live);
    await pickRisk(live);
    expect(await bring(live, step)).toBe('carried');
    const words = `commit ${step} ran analysis "by_zone", and would read its rows here under the pick of view "sheet" on column "risk" on table "stops", which commit ${first} landed and which is not here: this step is not carried — clear that pick first`;
    const [one, other] = [await opened(live), await opened(live)];
    for (const again of [one, other]) expect(await bring(again, step)).toBe(words);
    await risk(one); // the pick chooses here again, by the column that is back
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

  it('leaves behind the code that had it, also once a column of that name is back here', async () => {
    const live = open();
    const start = await risk(live);
    const [one, two] = [await run(live, 'score'), await run(live, 'score')];
    live.newPathAt(start, 'side');
    const place = await note(live);
    const again = await opened(live);
    again.newPathAt(two, 'there');
    again.newPathAt(place, 'here');
    for (const back of [false, true]) {
      if (back) await risk(again);
      const report = await again.adoptPath('there', { as: 'user' });
      expect(report.ok && report.steps.map(({ commitId }) => commitId)).toEqual([one, two]);
      for (const { skippedReason } of report.ok ? report.steps : []) expect(skippedReason).toMatch(/which this session could not make again: .*— run analysis "score" here again, once what it reads is here$/);
    }
  });
});
