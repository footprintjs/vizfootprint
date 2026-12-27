/**
 * RECORDS OF REAL SESSIONS, each one short enough to read: what a page gets, and what it has to know of it. Random sessions are in
 * `./sessionRecord.property.test.ts`, and steps that a session of this version would not write beside the files that read them.
 */
import { flowChart } from 'footprintjs';
import { keysReadFromMap, sliceForKey, sliceToJSON, stateAt, timeTravel } from 'foottrace';
import { describe, expect, it } from 'vitest';
import { defineAnalysis } from '../analysis/index.js';
import type { Cause } from '../cause/index.js';
import type { Row } from '../data/index.js';
import { buildDashboard, buildDashboardAsync, type AnalysisSlot, type BuiltinAnalysisDecl, type DashboardDef, type SourceAdapter } from '../def/index.js';
import { serializeLog, type CommitRecord } from '../log/index.js';
import type { DeclareAnalysisOptions } from '../session/index.js';
import { columnKey, sessionRecord, SessionRecordError, type SessionRecord } from './index.js';
import { shownBy } from './shown.coverage.helpers.js';
import { allCalculations } from '../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const DAYS: readonly Row[] = ([['mon', 12, 40, 'n'], ['tue', 15, 38, 'n'], ['wed', 21, 30, 's'], ['thu', 27, 18, 's'], ['fri', 30, 12, 's']] as const).map(([id, heat, cups, shop]) => ({ id, heat, cups, shop }));

/** The page's own code: it computes a column of `days` under this name, and may be a test. */
const coded = (id: string, name: string, test = false): AnalysisSlot => defineAnalysis({
  id, kind: test ? 'test' : 'transform', produces: 'columns', inputs: [], ...(test ? { test: { statistic: 'order', pValue: () => 0.04 } } : {}),
  build: () => flowChart('rank', (scope) => scope.$setValue(name, scope.$getArgs<{ given: number[] }>().given), 'rank').build(),
  toRunInput: (rows: readonly Row[]) => ({ given: rows.map((_, at) => at + 1) }),
  readOutput: () => ({ ok: true, output: { as: 'columns', table: 'days', columns: { [name]: { type: 'float' } } } }),
}) as AnalysisSlot;

const CAFE: DashboardDef = {
  data: { days: { rows: DAYS, key: 'id' }, shops: { rows: [{ id: 'n', seats: 20 }, { id: 's', seats: 8 }], key: 'id' } },
  defaultTable: 'days',
  actors: { bars: { actor: 'user', label: 'Bars' }, dots: { actor: 'user', label: 'Dots' } },
  encodings: [
    { viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'id', y: 'cups' } },
    { viewId: 'dots', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'heat', y: 'cups' } },
  ],
  analyses: { ranked: coded('ranked', 'rank'), judged: coded('judged', 'verdict', true), stopped: coded('stopped', 'cups', true) },
};
const open = (def = CAFE) => buildDashboard(def, { analyses: allCalculations }).createSession();
type Session = ReturnType<typeof open>;

const TWICE: BuiltinAnalysisDecl = { builtin: 'formula', table: 'days', name: 'twice', expression: 'heat * 2' };
const link = (x: string): BuiltinAnalysisDecl => ({ builtin: 'correlation', x, y: 'cups' });

async function compute(session: Session, id: string, def?: BuiltinAnalysisDecl, more: DeclareAnalysisOptions = {}): Promise<string> {
  const { commit, result } = await session.declareAnalysis(id, { ...(def === undefined ? {} : { def }), cause, ...more });
  if (commit === undefined) throw new Error(`no calculation landed: ${JSON.stringify(result)}`);
  return commit.id;
}
async function act(session: Session, step: object): Promise<string> {
  const answer = await session.dispatch({ ...step, cause } as Parameters<Session['dispatch']>[0]);
  if (!answer.ok || answer.commit === undefined) throw new Error(`no step landed: ${JSON.stringify(answer)}`);
  return answer.commit.id;
}
const pick = (session: Session, viewId: string, field: string, range: readonly [number, number] | null): Promise<string> => act(session, { verb: 'filter', viewId, field, range });

const recordOf = (session: Session, to?: string | null): SessionRecord => sessionRecord({ def: CAFE, log: session.log.records }, to === undefined ? {} : { to });
/** The steps on the way back from what stands under a key at the end of a path. */
const wayBack = ({ record, reads }: SessionRecord, key: string): readonly string[] => Object.keys(sliceToJSON(sliceForKey(record.commitLog, key, keysReadFromMap(reads))).nodes!);
const everythingIn = (made: SessionRecord): unknown => JSON.parse(JSON.stringify({ ...made, reads: [...made.reads], unknown: [...made.unknown], commitOf: [...made.commitOf] }));

/** Six steps: a pick that the answer stands on, a column, a pick on it, a pick that is gone again, and the answer. */
async function asked(): Promise<{ readonly session: Session; readonly ids: readonly string[] }> {
  const session = open();
  return {
    session,
    ids: [
      await pick(session, 'bars', 'cups', [15, 60]),
      await compute(session, 'twice', TWICE),
      await pick(session, 'dots', 'heat', [0, 20]),
      await pick(session, 'dots', 'heat', null),
      await compute(session, 'link', link('twice')),
      await act(session, { verb: 'reencode', viewId: 'dots', channel: 'x', field: 'twice' }),
    ],
  };
}

describe('the record of a session', () => {
  it('is walked by foottrace step by step, from what the definition shows', async () => {
    const { session } = await asked();
    const { record } = recordOf(session);
    // before the first step, after each one, and at the end
    expect(timeTravel(record).stops.map(({ kind, runtimeStageId }) => runtimeStageId || kind)).toEqual(['start', 'filter#1', 'analyze#2', 'filter#3', 'filter#4', 'analyze#5', 'reencode#6', 'end']);
    expect(record.initialState['encoding:dots:x']).toEqual({ kind: 'encoding', viewId: 'dots', channel: 'x', field: 'heat' });
    const [, , narrowed, cleared, , turned] = record.commitLog.map((_, step) => stateAt(record, step).state);
    expect(Object.keys(narrowed!).filter((key) => key.startsWith('selection:'))).toEqual(['selection:bars', 'selection:dots']);
    expect(Object.keys(cleared!).filter((key) => key.startsWith('selection:'))).toEqual(['selection:bars']);
    expect(turned!['encoding:dots:x']).toMatchObject({ field: 'twice' });
  });

  it('leads back from an answer to the steps that it stands on, and to their commits', async () => {
    const { session, ids } = await asked();
    const made = recordOf(session);
    expect(wayBack(made, 'analysis:link')).toEqual(['analyze#5', 'filter#1', 'analyze#2']);
    expect(wayBack(made, 'encoding:dots:x')).toEqual(['reencode#6', 'analyze#2']);
    expect([...made.commitOf.values()]).toEqual(ids);
    expect(made.reads.get('analyze#5')).toEqual(['selection:bars', columnKey('days', 'twice')]);
    expect(made.reads.get('filter#4')).toEqual([]);
    expect(made.unknown.size).toBe(0);
  });

  it('names the picks that `why` names, and beside them the steps that made the columns it read', async () => {
    const { session, ids } = await asked();
    const why = session.why({ kind: 'hypothesis', analysisId: 'link' });
    const made = recordOf(session);
    expect(why.ok && why.commits.filter(({ kind }) => kind === 'input-selection').map(({ id }) => id)).toEqual([ids[0]]);
    expect(wayBack(made, 'analysis:link').map((id) => made.commitOf.get(id))).toEqual([ids[4], ids[0], ids[1]]);
  });

  it('is asked about an earlier step with the index of the step after it', async () => {
    const { session } = await asked();
    await pick(session, 'bars', 'cups', null);
    await compute(session, 'link', link('heat'));
    const { record, reads } = recordOf(session);
    const writer = (options = {}): string | undefined => sliceToJSON(sliceForKey(record.commitLog, 'analysis:link', keysReadFromMap(reads), options)).writerId;
    expect([writer(), writer({ before: 6 })]).toEqual(['analyze#8', 'analyze#5']);
  });
});

describe('the path', () => {
  it('ends at the step that is named, and without one at the last step of the log', async () => {
    const { session, ids } = await asked();
    expect(session.newPathAt(ids[1]!, 'other')).toMatchObject({ ok: true });
    await compute(session, 'link', link('heat'));
    const stepsTo = (to?: string | null): readonly string[] => [...recordOf(session, to).commitOf.keys()];
    const [tipOfMain, tipOfOther] = ['main', 'other'].map((name) => session.paths().find((path) => path.name === name)!.tip);
    expect(stepsTo(tipOfMain)).toEqual(['filter#1', 'analyze#2', 'filter#3', 'filter#4', 'analyze#5', 'reencode#6']);
    expect(stepsTo(tipOfOther)).toEqual(['filter#1', 'analyze#2', 'analyze#7']);
    expect(stepsTo()).toEqual(stepsTo(tipOfOther));
    expect(stepsTo(ids[0])).toEqual(['filter#1']);
  });

  it('has the start alone where it ends before the first step, and where nothing happened', async () => {
    const { session } = await asked();
    for (const made of [recordOf(session, null), recordOf(open())]) {
      expect(made.record.commitLog).toEqual([]);
      expect(Object.keys(made.record.initialState)).toEqual(['encoding:bars:x', 'encoding:bars:y', 'encoding:dots:x', 'encoding:dots:y']);
      expect(timeTravel(made.record).stops).toEqual([]);
    }
  });

  it('is refused in words where the log has no such step', async () => {
    const { session } = await asked();
    expect(() => recordOf(session, 'elsewhere')).toThrow(new SessionRecordError('the log has no commit "elsewhere", so no path ends there'));
  });

  it('is refused in words where a commit or the definition cannot be read: a file may have been damaged', async () => {
    const { session } = await asked();
    await compute(session, 'warmer', { builtin: 'derive', table: 'days', name: 'warmer', column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: 'heat' }, { lit: 1 }] } } });
    const log = session.log.records;
    const holding = (viewId: string, value: unknown, field = 'title') => () => sessionRecord({ def: CAFE, log: [{ ...log[0]!, viewId, field, value }] });
    const inside = (id: string, viewId: string): SessionRecordError =>
      new SessionRecordError(`commit "${id}" cannot be read with this definition. Its value may not be one that a step on "${viewId}" has, or \`buildDashboard\` may refuse the definition too`);
    for (const [viewId, value] of [['link:bars:interval→dots', 'x'], ['prose:bars', 'x'], ['prose:bars', { text: 'x', author: {}, refs: [null] }]] as const) {
      expect(holding(viewId, value)).toThrow(inside('s1', viewId));
    }
    // …and a name that no key can carry is refused for what it is
    expect(holding('encoding:bars', 'heat', 'x\u001f')).toThrow(/holds a character \(U\+001F\)/);

    const under = (part: object) => () => sessionRecord({ def: { ...CAFE, ...part }, log });
    for (const part of [{ encodings: [null] }, { relations: 'x' }, { links: [null] }, { prose: [{}] }]) {
      expect(under(part)).toThrow(new SessionRecordError('the definition cannot be read. `buildDashboard` says what is wrong with a definition'));
    }
    // …and what only a step asks for is found at that step
    expect(under({ data: { ...CAFE.data, days: { rows: DAYS, absence: [null] } } })).toThrow(inside('s7', 'analysis:warmer'));
    // the error that it ended in is kept for whoever looks for the damage
    expect(under({ encodings: [null] })).toThrow(expect.objectContaining({ cause: expect.any(TypeError) }));
  });
});

describe('the rows of a calculation', () => {
  it('come from the page where it handed in others than the table has: the record says so, and the way back is marked', async () => {
    const session = open();
    await compute(session, 'twice', TWICE);
    await compute(session, 'link', link('twice'), { input: DAYS.map((row) => ({ ...row, twice: 100 - Number(row['heat']) })) });
    const { record, reads, unknown } = recordOf(session);
    expect(reads.get('analyze#2')).toEqual([]);
    expect(unknown.get('analyze#2')).toEqual(['The page handed in the rows of this calculation. No log carries rows, so nobody can say here where they came from.']);
    expect(sliceToJSON(sliceForKey(record.commitLog, 'analysis:link', keysReadFromMap(reads))).nodes!['analyze#2']).toMatchObject({ incompleteSources: ['args'] });
  });

  it('are taken for those of the table where a version before 11.8.0 recorded the step, which does not say that the page handed them in', async () => {
    const session = open();
    await compute(session, 'twice', TWICE);
    await compute(session, 'link', link('twice'), { input: DAYS.map((row) => ({ ...row, twice: 100 - Number(row['heat']) })) });
    const older = session.log.records.map((commit) => ({ ...commit, value: { ...(commit.value as object), rows: undefined } }));
    const { reads, unknown } = sessionRecord({ def: CAFE, log: older });
    expect(reads.get('analyze#2')).toEqual([columnKey('days', 'twice')]);
    expect(unknown.size).toBe(0);
  });

  it('are those of the table where the page handed in the same ones', async () => {
    const session = open();
    await compute(session, 'twice', TWICE);
    await compute(session, 'link', link('twice'), { input: DAYS.map((row) => ({ ...row, twice: Number(row['heat']) * 2 })) });
    const { reads, unknown } = recordOf(session);
    expect(reads.get('analyze#2')).toEqual([columnKey('days', 'twice')]);
    expect(unknown.size).toBe(0);
  });

  it('are not all of them where the page’s own code was handed some columns: only what it saw is named', async () => {
    const session = open();
    await compute(session, 'twice', TWICE);
    await compute(session, 'half', { ...TWICE, name: 'half' } as BuiltinAnalysisDecl);
    await compute(session, 'ranked', undefined, { input: DAYS.map(({ id, heat }) => ({ id, half: Number(heat) * 2 })) });
    const { record, unknown } = recordOf(session);
    expect(unknown.get('analyze#3')).toEqual([
      'This step ran the page\'s own code over table "days". Its commit does not say which columns the code read, or whether it read another table. Steps before it made these columns there: "half".',
    ]);
    expect(stateAt(record, 2).state[columnKey('days', 'rank')]).toEqual({ kind: 'column', table: 'days', name: 'rank', analysisId: 'ranked', commitId: session.log.records[2]!.id });
  });

  it('are all of them for a test in the page’s own code that made a column. Where none could land, nobody can tell', async () => {
    const session = open();
    await pick(session, 'bars', 'cups', [15, 60]);
    await compute(session, 'judged');
    await compute(session, 'stopped'); // the table has a column `cups` of its own
    const { record, reads, unknown } = recordOf(session);
    const ran = 'This step ran the page\'s own code over table "days". Its commit does not say which columns the code read, ';
    expect(reads.get('analyze#2')).toEqual([]);
    expect(unknown.get('analyze#2')).toEqual([`${ran}or whether it read another table.`]);
    expect(reads.get('analyze#3')).toEqual(['selection:bars']);
    expect(unknown.get('analyze#3')).toEqual([`${ran}whether it read another table, or whether a pick narrowed its rows. Steps before it made these columns there: "verdict".`]);
    expect(Object.keys(stateAt(record, 2).state).filter((key) => key.startsWith('column:'))).toEqual([columnKey('days', 'verdict')]);
  });
});

describe('a pick that no session counts', () => {
  it('changes nothing in the record either: the pick before it stays in force', async () => {
    const saved = open();
    const first = await pick(saved, 'bars', 'cups', [15, 60]);
    const [ranged] = saved.log.records;
    // no session of this version lands these, and a log may hold them
    const uncounted: readonly Partial<CommitRecord>[] = [
      { viewId: 'bars', field: 'pValue', value: 'low' },
      { viewId: 'bars', field: 'pValue', value: null },
      { viewId: 'pie', field: 'cups', value: 30, actorMeta: { actor: 'user', label: 'Pie' } },
    ];
    const log = [ranged!, ...uncounted.map((step, at): CommitRecord => ({ ...ranged!, kind: 'point', id: `x${at + 1}`, parent: at === 0 ? first : `x${at}`, ...step }))];
    const session = open();
    expect(await session.replay(serializeLog(log))).toMatchObject({ ok: true });
    await compute(session, 'link', link('heat'));
    const made = recordOf(session);
    expect([...made.commitOf]).toEqual([['filter#1', first], ['select#2', 'x1'], ['select#3', 'x2'], ['select#4', 'x3'], ['analyze#5', session.log.records[4]!.id]]);
    expect(wayBack(made, 'analysis:link')).toEqual(['analyze#5', 'filter#1']);
    expect([...made.unknown]).toEqual([
      ['select#2', ['A session keeps the name "pValue" for itself, so it does not count this step.']],
      ['select#3', ['A session keeps the name "pValue" for itself, so it does not count this step.']],
      ['select#4', ['The definition has no chart "pie", so a session does not count this step.']],
    ]);
    const why = session.why({ kind: 'hypothesis', analysisId: 'link' });
    expect(why.ok && why.commits.filter(({ kind }) => kind === 'input-selection').map(({ id }) => id)).toEqual([first]);
    expect([...shownBy(session).keys()].filter((key) => key.startsWith('selection:'))).toEqual(['selection:bars']);
  });
});

describe('a column stands as the step made it', () => {
  const TWICE_OF_DAYS = columnKey('days', 'twice');
  /** Is it in the record at the end of the log, and does the open session show it? */
  const twiceIn = (session: Session): { readonly record: boolean; readonly session: boolean } => {
    const { record } = recordOf(session);
    return { record: TWICE_OF_DAYS in stateAt(record, record.commitLog.length - 1).state, session: shownBy(session).has(TWICE_OF_DAYS) };
  };

  it('also after a source brought new rows, where the session lost it', async () => {
    let current = { rows: DAYS, version: 'one' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ ...current, rows: current.rows.map((row) => ({ ...row })), retrievedAt: 'now' }), close: async () => {} }),
    };
    const dashboard = await buildDashboardAsync({ ...CAFE, data: { ...CAFE.data, days: { source: { format: 'rows', via: 'http', at: 'https://example.test/days' }, key: 'id' } } }, { analyses: allCalculations, sources: [carrier] });
    const session = dashboard.createSession();
    await compute(session, 'twice', TWICE);
    expect(twiceIn(session)).toEqual({ record: true, session: true });
    current = { rows: DAYS.slice(1), version: 'two' };
    expect((await dashboard.refresh(['days'])).tables['days']).toMatchObject({ changed: true });
    expect(twiceIn(session)).toEqual({ record: true, session: false });
  });

  it('also in a saved session where nobody can make it again, because its rows are on no log', async () => {
    const session = open();
    await compute(session, 'twice', TWICE, { input: DAYS.map((row) => ({ ...row, heat: 1 })) });
    const opened = open();
    expect(await opened.replay(serializeLog(session.log.records))).toMatchObject({ ok: true });
    expect(twiceIn(session)).toEqual({ record: true, session: true });
    expect(twiceIn(opened)).toEqual({ record: true, session: false });
    expect(everythingIn(recordOf(opened))).toEqual(everythingIn(recordOf(session)));
  });
});

describe('what a page hands in and gets back', () => {
  it('is its own: what it changes in a record is in no other one, and not in the definition or the log', async () => {
    const def: DashboardDef = { ...CAFE, prose: [{ viewId: 'bars', slots: { title: { text: 'Cups', author: { kind: 'human', by: 'Kim' } } } }], links: [{ source: 'bars', kind: 'interval', target: 'dots', response: 'filter' }] };
    const session = open(def);
    await pick(session, 'bars', 'cups', [15, 60]);
    await act(session, { verb: 'describe', viewId: 'dots', slot: 'title', record: { text: 'Heat', author: { kind: 'human', by: 'Kim' } } });
    const saved = { def, log: session.log.records };
    const [untouched, before] = [everythingIn(sessionRecord(saved)), JSON.stringify([def.prose, def.links, session.log.records])];
    const spoil = (held: unknown): void => {
      if (typeof held !== 'object' || held === null || Object.isFrozen(held)) return;
      for (const name of Object.keys(held)) {
        spoil((held as Record<string, unknown>)[name]);
        if (Array.isArray(held)) held[Number(name)] = 'spoiled';
        else Reflect.set(held, name, 'spoiled');
      }
    };
    const mine = sessionRecord(saved);
    spoil(mine.record);
    expect(everythingIn(mine)).not.toEqual(untouched);
    expect(everythingIn(sessionRecord(saved))).toEqual(untouched);
    expect(JSON.stringify([def.prose, def.links, session.log.records])).toBe(before);
  });

  it('is the same from the records, and from the text that a page saves', async () => {
    const { session } = await asked();
    expect(everythingIn(sessionRecord({ def: CAFE, log: serializeLog(session.log.records) }))).toEqual(everythingIn(recordOf(session)));
  });

  it('has the default table of the session where the session had one of its own', async () => {
    const def: DashboardDef = { ...CAFE, encodings: CAFE.encodings!.map(({ initial: _, ...view }) => view) };
    const session = buildDashboard(def, { analyses: allCalculations }).createSession({ defaultTable: 'shops' });
    await compute(session, 'room', { builtin: 'formula', table: 'shops', name: 'room', expression: 'seats * 2' }, { table: 'shops' });
    await act(session, { verb: 'reencode', viewId: 'bars', channel: 'y', field: 'room' });
    const saved = { def, log: session.log.records };
    expect(sessionRecord({ ...saved, defaultTable: 'shops' }).reads.get('reencode#2')).toEqual([columnKey('shops', 'room')]);
    expect(sessionRecord(saved).reads.get('reencode#2')).toEqual([]);
  });
});
