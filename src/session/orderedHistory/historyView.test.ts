/**
 * The wait travels with what a reader door reads.
 *
 * A reader door does not need the object the restore door returned. It reads
 * `session`, `identity`, `lineage`, `complete`, `witness`, `length` and `at`
 * from whatever it is given as the history, and the grant must name that very
 * `session`. So "which reader records this history names" is kept with the
 * session and the lineage, and a copy, a proxy, an heir or a hand-written view
 * of a waiting history waits as the history itself does. A view whose session
 * and lineage this package did not make together is refused: the door denies
 * by default, and a host cannot write the pair down.
 *
 * Every row runs through the public doors, with the host of
 * `readerHost.coverage.helpers.ts`. "Refused" always means: in words, with 0
 * store calls and the store equal after.
 *
 * | the history is | given as | ordinary, native-match | native-undo, native-link, value-omission |
 * |---|---|---|---|
 * | waiting (an earlier checkpoint, no statement) | itself, a spread copy, a Proxy, an heir (`Object.create`), a view of the seven fields | refused: it waits | refused: it waits |
 * | restored with `'moved'`, keys respelled | each of the five | continues with the owed acts | itself continues; another object is refused by that door's own check, as before this change |
 * | restored from a checkpoint of this release | each of the five | continues with the owed acts | the same |
 * | new | each of the five | starts from the first act | the same |
 * | any of the four | a view that forwards another session, another lineage, the session of another history, no session, or nothing at all | refused: not a history this package made | the same |
 *
 * Column history and the dashboard join make their history themselves from the
 * host's checkpoint, so a host hands them no view. Their rows (the checkpoint
 * itself, a copy of it) are in `readerRecords.test.ts` and in
 * `test/dashboard-join/earlierKeys.mjs`.
 */
import { describe, expect, it } from 'vitest';
import { openHistoryReader, openOrderedHistory, type OrderedHistory } from '../index.js';
import { respelledKey } from './earlierSpelling.fixture.js';
import { create, deliver, DOORS, durable, hostBefore, identity, open, restore, selects, WAITING, type Door, type Durable } from './readerHost.coverage.helpers.js';

const NOT_MADE = 'What this door was given as its history has no `session` and `lineage` of a history this package opened or restored. ' +
  'It cannot tell which reader records were stored for such a history, so no reader is opened and the store is not read. ' +
  'Pass the history that `openOrderedHistory` or `restoreOrderedHistory` returned, or a view of it that forwards `session` and `lineage` unchanged.';

/** The seven fields a reader door reads, forwarded by hand as a host's own wrapper would. */
const fields = (history: OrderedHistory) => ({
  session: history.session, identity: history.identity, lineage: history.lineage, witness: history.witness,
  get complete() { return history.complete; }, get length() { return history.length; }, at: (index: number) => history.at(index),
});
type Shape = (history: OrderedHistory) => OrderedHistory;
const view = (make: (history: OrderedHistory) => object) => make as Shape;

const ITSELF = 'the history itself';
const CARRIES: readonly (readonly [string, Shape])[] = [
  [ITSELF, history => history],
  ['a spread copy', view(history => ({ ...history }))],
  ['a Proxy', view(history => new Proxy(history, {}))],
  ['an heir made by Object.create', view(history => Object.create(history) as object)],
  ['a hand-written view of the seven fields', view(fields)],
];
const UNPLACED: readonly (readonly [string, Shape])[] = [
  ['a view that forwards another session', view(history => ({ ...fields(history), session: create() }))],
  ['a view that forwards another lineage', view(history => ({ ...fields(history), lineage: crypto.randomUUID() }))],
  ['a view that forwards the session of another history', view(history => ({ ...fields(history), session: openOrderedHistory(create(), identity).session }))],
  ['a view with no session', view(history => ({ ...fields(history), session: undefined }))],
];

/** The four states a history can be in, each with its host and the acts every door owes next. */
const STATES = {
  async waiting() {
    const { host, checkpoint } = await hostBefore();
    return { host, history: await restore(checkpoint), owed: undefined };
  },
  async "restored with 'moved'"() {
    const { host, checkpoint } = await hostBefore();
    host.respell(respelledKey);
    return { host, history: await restore(checkpoint, 'moved'), owed: ['s21', 's22'] };
  },
  async 'restored from a checkpoint of this release'() {
    const { host, checkpoint } = await hostBefore('current');
    return { host, history: await restore(checkpoint), owed: ['s21', 's22'] };
  },
  async new() {
    const history = openOrderedHistory(create(), identity, { nativeUndo: true });
    await selects(history, 2);
    return { host: durable(), history, owed: ['s1', 's2'] };
  },
} as const;
type State = keyof typeof STATES;
const states = Object.keys(STATES) as State[];
const cases = <T extends readonly (readonly [string, Shape])[]>(shapes: T, among: readonly State[] = states) =>
  among.flatMap(state => shapes.flatMap(([name, shape]) => DOORS.map(door => [state, name, door, shape] as const)));

/** Refused in words, with no store call and the store as it was. */
function refused(door: Door, given: OrderedHistory, host: Durable, words: string) {
  const before = host.snapshot();
  host.counted.transactions = 0;
  expect(() => open(door, given, host)).toThrow(words);
  expect(host.counted.transactions).toBe(0);
  expect(host.snapshot()).toBe(before);
}

/** What a door that looks its history up by the object itself says about any other object. These lines are older than this change. */
const OWN_OBJECT_ONLY: Partial<Record<Door, string>> = {
  'native-undo': 'native undo consumer or store partition unavailable',
  'native-link': 'native link consumer or store partition unavailable',
  'value-omission': 'value omission grant or native history unavailable',
};

describe('a waiting history waits in every shape a door can read it in', () => {
  it.each(cases(CARRIES, ['waiting']))('%s history, given as %s: the %s door refuses it in words and does not call the store', async (state, _name, door, shape) => {
    const { host, history } = await STATES[state]();
    refused(door, shape(history), host, WAITING);
  });
});

describe('a history that does not wait opens in the shapes it opened in before', () => {
  it.each(cases(CARRIES, states.filter(state => state !== 'waiting')))('%s history, given as %s: the %s door', async (state, name, door, shape) => {
    const { host, history, owed } = await STATES[state]();
    const own = OWN_OBJECT_ONLY[door];
    if (name !== ITSELF && own) return refused(door, shape(history), host, own);
    expect(deliver(door, open(door, shape(history), host), host).acts).toEqual(owed);
  });
});

describe('a view this package cannot place is refused, whatever the history behind it', () => {
  it.each(cases(UNPLACED))('%s history, given as %s: the %s door refuses it in words and does not call the store', async (state, _name, door, shape) => {
    const { host, history } = await STATES[state]();
    refused(door, shape(history), host, NOT_MADE);
  });

  it.each([[undefined], [null], [{}], ['history']])('refuses %j given as the history, and opens once it is given the history a door returned', async given => {
    const { host, history, owed } = await STATES.new();
    const grant = { session: history.session, reader: 'reader', revision: 'policy', allows: () => true };
    expect(() => openHistoryReader(given as never, host.store, () => grant)).toThrow(NOT_MADE);
    expect(host.counted.transactions).toBe(0);
    // The sentence's advice, followed: the returned history, and a view that forwards `session` and `lineage` unchanged.
    expect(deliver('ordinary', openHistoryReader(history, host.store, () => grant), host).acts).toEqual(owed);
    const forwarded = durable();
    expect(deliver('ordinary', openHistoryReader(fields(history) as never, forwarded.store, () => grant), forwarded).acts).toEqual(owed);
  });
});
