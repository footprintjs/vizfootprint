/**
 * A KIND OF CALCULATION THAT A PAGE BRINGS, in a session: its records act, are made again and are explained like those of the
 * library (`../def/builtin/brought/README.md`). The kinds here are `movingMean` (lands a column), `perGroup` (cuts a table) and
 * `besideSum` (reads a table beside its own); the doors of a definition are in `../def/broughtKinds.def.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import type { Row } from '../data/index.js';
import { besideSum, BROUGHT, movingMean, perGroup } from '../def/builtin/brought/kinds.coverage.helpers.js';
import { analysisRecord, buildDashboard, type CalculationKind, type DashboardDef } from '../def/index.js';
import { sessionRecord, SessionRecordError } from '../record/index.js';
import { serializeLog } from '../log/index.js';
import { commitWords, openOrderedHistory, restoreOrderedHistory, type DeclareAnalysisOptions, type InteractionSession } from './index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const STOPS: readonly Row[] = [['a', 'n', 2], ['b', 's', 4], ['c', 's', 9]].map(([id, zone, minutes]) => ({ id, zone, minutes }));
const ZONES: readonly Row[] = [{ id: 'n', size: 1 }, { id: 's', size: 2 }];
const DEF: DashboardDef = {
  data: { stops: { rows: STOPS, key: 'id' }, zones: { rows: ZONES, key: 'id' } },
  defaultTable: 'stops',
  relations: [{ from: { table: 'stops', column: 'zone' }, to: { table: 'zones', column: 'id' } }],
  actors: { bars: { actor: 'user', label: 'Bars' } },
  encodings: [{ viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'id', y: 'minutes' } }],
};
const open = (analyses: readonly CalculationKind[] | undefined = BROUGHT, def = DEF): InteractionSession => buildDashboard(def, { analyses }).createSession();

const mean = (name: string, more: { readonly column?: string; readonly window?: number } = {}) => analysisRecord(movingMean, { column: 'minutes', name, window: 2, table: 'stops', ...more });
const ALL = {
  calm: mean('calm'),
  lines: analysisRecord(perGroup, { by: 'zone', name: 'lines', table: 'stops' }),
  around: analysisRecord(besideSum, { from: 'zones', name: 'around' }),
};

const WEIGHED = { required: { ...movingMean.takes.required, weights: 'json' }, optional: movingMean.takes.optional };

const act = (session: InteractionSession, id: keyof typeof ALL, options: Partial<DeclareAnalysisOptions> = {}) => session.declareAnalysis(id, { def: ALL[id], table: 'stops', cause, ...options });
async function rows(session: InteractionSession, table: string, columns: readonly string[]): Promise<unknown> {
  const read = await session.viewQuery({ table, columns });
  return read.ok ? read.rows.map((row) => columns.map((name) => row[name])) : read.rejected;
}
/** Everything the three acts landed, as a reader sees it now. */
const landed = async (session: InteractionSession): Promise<unknown> => [await rows(session, 'stops', ['id', 'calm', 'around']), await rows(session, 'lines', ['zone', 'how_many'])];
const LANDED = [[['a', 2, 3], ['b', 3, 3], ['c', 6.5, 3]], [['n', 1], ['s', 2]]];

/** A session in which each of the three has acted. */
async function walked(): Promise<InteractionSession> {
  const session = open();
  for (const id of ['calm', 'lines', 'around'] as const) expect(await act(session, id), id).toMatchObject({ commit: { id: expect.any(String) } });
  return session;
}

describe('a record of a kind that the page brings', () => {
  it('acts by its record: a column, a table, and an answer over a table beside its own', async () => {
    expect(await landed(await walked())).toEqual(LANDED);
  });

  it('acts for an assistant too', async () => {
    const session = open();
    expect(await act(session, 'calm', { as: 'agent' })).toMatchObject({ materialized: ['calm'] });
    expect(await rows(session, 'stops', ['calm'])).toEqual([[2], [3], [6.5]]);
  });

  it('acts from a screen, where a record that cannot be is a refusal in words', async () => {
    const session = open([movingMean]);
    const analyze = (id: keyof typeof ALL) => session.dispatch({ verb: 'analyze', analysisId: id, def: ALL[id], table: 'stops', cause });
    expect(await analyze('calm')).toMatchObject({ ok: true, analysis: { materialized: ['calm'] } });
    expect(await analyze('lines')).toMatchObject({ ok: false });
    expect(session.gaps()).toMatchObject([{ op: 'analyze', detail: expect.stringContaining('analysis "lines" could not be declared: invalid builtin analysis: builtin analysis.builtin "perGroup" is not a builtin analysis') }]);
  });

  it('holds the names that it lands', async () => {
    const session = await walked();
    expect(await session.declareAnalysis('other', { def: mean('calm', { window: 3 }), table: 'stops', cause, as: 'agent' })).toMatchObject({ gap: { code: 'guard-failed' } });
    expect(await rows(session, 'stops', ['calm'])).toEqual([[2], [3], [6.5]]);
  });

  it('refuses a record with options that the kind does not take, and one of a kind that nobody brought', async () => {
    const session = open([movingMean]);
    await expect(act(session, 'calm', { def: mean('calm', { window: 0 }) })).rejects.toThrow('window must be a whole number of at least 1');
    await expect(act(session, 'lines')).rejects.toThrow('"perGroup" is not a builtin analysis');
    expect(session.log.records).toEqual([]);
  });

  it.each([
    ['its judge', (sort: (record: object) => object) => ({ takes: { ...WEIGHED, judge: sort } }), 'could not answer `judge`: TypeError'],
    ['what fills it in', (sort: (record: object) => object) => ({ takes: WEIGHED, settled: sort }), 'could not answer `settled`: TypeError'],
    ['a copy that fills it in', () => ({ takes: WEIGHED, settled: (record: { weights: number[] }) => ({ ...record, weights: [...record.weights].sort() }) }), 'may only fill in what a record leaves out (`settled`), and the same whenever it is asked: it changed "weights"'],
  ])('is not changed by the code of its kind: %s is refused where it tries, and nothing lands', async (_, more, says) => {
    const sort = (record: object): object => { (record as { weights: number[] }).weights.sort(); return record; };
    const session = open([{ ...movingMean, ...more(sort) } as unknown as CalculationKind]);
    const weights = [3, 1, 2];
    await expect(act(session, 'calm', { def: { ...ALL.calm, weights } as unknown as typeof ALL.calm })).rejects.toThrow(says);
    expect([session.log.records, weights]).toEqual([[], [3, 1, 2]]);
  });

  it('lands nothing when its answer is another than its kind says', async () => {
    const names = () => ({ columns: ['calmer'], all: true });
    const session = open([{ ...movingMean, names } as CalculationKind]);
    await expect(act(session, 'calm')).rejects.toThrow('it says that it lands "calmer", and the answer has "calm". Nothing landed');
    expect([session.log.records, await rows(session, 'stops', ['calm'])]).toEqual([[], 'table "stops" has no column "calm" to return']);
  });

  it('is in the reasons of a chart that shows its column', async () => {
    const session = await walked();
    const shown = await session.dispatch({ verb: 'reencode', viewId: 'bars', channel: 'y', field: 'calm', cause });
    expect(shown.ok).toBe(true);
    const why = session.why({ kind: 'chart', viewId: 'bars' });
    expect(why.ok && why.commits.map(({ id }) => id)).toContain(session.log.records[0]!.id);
  });

  it('is said in the history by its own words, where the reader is handed the kinds', async () => {
    const said = (await walked()).log.records.map((commit) => [commitWords(commit, undefined, { analyses: BROUGHT }), commitWords(commit)]);
    expect(said).toEqual([
      ['added column calm from minutes, over 2 rows', 'analysis calm'],
      ['added table lines', 'analysis lines'],
      ['added column around', 'analysis around'],
    ]);
  });
});

describe('a saved session with acts of kinds that the page brings', () => {
  /** `movingMean`, whose records may leave out how many rows it goes over. */
  const filling = (settled: (record: { readonly window?: number }) => object) =>
    ({ ...movingMean, takes: { required: { column: 'string', name: 'string' }, optional: { table: 'string', window: 'whole' } }, settled }) as unknown as CalculationKind;
  const LOOSE = { builtin: 'movingMean', table: 'stops', column: 'minutes', name: 'calm' } as unknown as typeof ALL.calm;

  it('shows the numbers that its log says, also where the kind filled in a part of the record', async () => {
    let asked = 1;
    const kinds = [filling((record) => ({ window: ++asked, ...record }))]; // another default each time that it is asked
    const session = open(kinds);
    await act(session, 'calm', { def: LOOSE });
    expect([session.log.records[0]!.value, await rows(session, 'stops', ['calm'])]).toMatchObject([{ def: { window: 2 } }, [[2], [3], [6.5]]]);
    const again = open(kinds);
    expect([await again.replay(serializeLog(session.log.records)), await rows(again, 'stops', ['calm'])]).toMatchObject([{ ok: true }, [[2], [3], [6.5]]]);
  });

  it('is not begun where the kind would fill in a filled record otherwise, and is not opened where it does so since', async () => {
    const odd = filling((record) => ({ ...record, window: (record.window ?? 1) + 1 }));
    const session = open([odd]);
    await expect(act(session, 'calm', { def: LOOSE })).rejects.toThrow('it changed "window"');
    expect(session.log.records).toEqual([]);
    const saved = serializeLog((await walked()).log.records.slice(0, 1));
    expect(await open([odd]).replay(saved)).toMatchObject({ ok: false, gap: { detail: expect.stringContaining('it changed "window"') } });
  });

  it('is made again, from its log and from its ordered history', async () => {
    const log = JSON.stringify((await walked()).log.records);
    const again = open();
    expect(await again.replay(log)).toMatchObject({ ok: true });
    expect(await landed(again)).toEqual(LANDED);

    const identity = { stream: 'stops', generation: 'one', dataRevision: 'rows' };
    const history = openOrderedHistory(open(), identity);
    for (const id of ['calm', 'lines', 'around'] as const) await act(history.session, id);
    const { body, sha256 } = await history.checkpoint();
    expect(await landed((await restoreOrderedHistory(() => open(), identity, body, sha256)).session)).toEqual(LANDED);
  });

  it('is not opened when the page did not bring the kind again, and nothing of it is there', async () => {
    const without = open([movingMean]);
    const answer = await without.replay(JSON.stringify((await walked()).log.records));
    expect(answer).toMatchObject({ ok: false, gap: { code: 'guard-failed', detail: expect.stringContaining('commit #1 "s2" cannot be re-performed: analysis "lines"') } });
    expect(without.log.records).toEqual([]);
  });

  it('says what is not here when its kind now says another thing than it makes', async () => {
    const turned = open([{ ...movingMean, names: () => ({ columns: ['calmer'], all: true }) } as CalculationKind, perGroup, besideSum]);
    const answer = await turned.replay(JSON.stringify((await walked()).log.records));
    expect(answer).toMatchObject({ ok: true, landed: 3, reran: 2, filed: 1 });
    expect(turned.gaps()).toMatchObject([{ detail: expect.stringContaining('it says that it lands "calmer", and the answer has "calm". Nothing landed') }]);
    expect([await rows(turned, 'stops', ['calm']), await rows(turned, 'stops', ['around'])]).toEqual(['table "stops" has no column "calm" to return', [[3], [3], [3]]]);
  });

  it('is read by `sessionRecord`, which has to be handed the kinds as well', async () => {
    const session = await walked();
    await session.declareAnalysis('calmer', { def: mean('calmer', { column: 'calm' }), table: 'stops', cause });
    const saved = { def: DEF, log: session.log.records };
    const [made, blind] = [sessionRecord({ ...saved, analyses: BROUGHT }), sessionRecord(saved)];
    expect([made.reads.get('analyze#4'), [...made.unknown]]).toEqual([['column:stops:calm'], []]);
    // without them nobody guesses: every one of these steps says so
    expect(blind.reads.get('analyze#4')).toEqual([]);
    expect([...blind.unknown].map(([step, [said]]) => [step, said])).toEqual(['analyze#1', 'analyze#2', 'analyze#3', 'analyze#4'].map((step) => [step, expect.stringContaining('cannot read the record that this calculation ran')]));
    expect(() => sessionRecord({ ...saved, analyses: [movingMean, movingMean] })).toThrow(new SessionRecordError('options.analyses[1].builtin "movingMean" is there twice: one name has one kind'));
  });
});

describe('an act that is brought over to another path', () => {
  it('is made again there', async () => {
    const session = await walked();
    const [first, , last] = session.log.records.map(({ id }) => id);
    expect(session.newPathAt(first!, 'other').ok).toBe(true);
    expect(await rows(session, 'stops', ['around'])).toBe('table "stops" has no column "around" to return');
    expect(await session.bringOver(last!, { as: 'user' })).toMatchObject({ ok: true });
    expect(await rows(session, 'stops', ['around'])).toEqual([[3], [3], [3]]);
  });
});
