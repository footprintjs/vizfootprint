/**
 * The history knows which reader records were stored for it.
 *
 * A reader finds its position only under the exact key it was stored under,
 * and this release spells reader keys differently from the release before.
 * The checkpoint body names the reader records stored for its history
 * (`readerRecords`). A body without the field was written before, under the
 * earlier spelling, and the host says once what became of those records.
 *
 * Every case runs through the public doors of `vizfootprint/session`. The host
 * "before" is written by this release and then spelled as the release before
 * wrote it (`earlierSpelling.fixture.ts`).
 *
 * | case | at restore | at a reader door |
 * |---|---|---|
 * | a new history | (no restore) the statement is refused in words at open | opens; starts from the first act |
 * | a checkpoint of this release | restores; the statement is refused in words | opens; continues with the owed acts |
 * | an earlier checkpoint, no statement | restores | refused in words at each door (ordinary, native-match, native-undo, native-link, value-omission, column history); the store is not called and is equal before and after |
 * | earlier, `'moved'`, keys respelled as the CHANGELOG table says | restores | each door continues with exactly the owed acts and recovers the earlier acceptance |
 * | earlier, `'moved'`, a store that keeps one record and ignores its key | restores | continues with the owed acts |
 * | earlier, `'moved'`, keys NOT respelled (the host's statement is false) | restores | finds nothing and delivers from the first act |
 * | earlier, `'dropped'`, records deleted | restores | starts from the first act |
 * | earlier, checkpointed again without a statement | the new checkpoint names no records; restoring it | still refused; `'moved'` then opens |
 * | earlier, `'moved'`, then checkpointed | the new checkpoint names its records; restores with no statement | opens; the statement is refused in words |
 * | another value (`'kept'`, `true`, `null`, `'MOVED'`) | refused in words | - |
 * | a checkpoint that names records this release does not read | refused in words that say what it reads | - |
 * | column history given no reader store | - | refused in words at open and at reopen; a store then reopens the same capsule |
 * | the recipe the sentences point to | - | CHANGELOG.md prints it under "Stored reader keys", one row for each earlier key start |
 * | a typed host | nothing forces a value: the store is `{ transaction }` and the option is optional (compile probe at the end) | - |
 *
 * The dashboard join's cases are in `test/dashboard-join/earlierKeys.mjs`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import type { DashboardDef } from '../../def/index.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import {
  openColumnHistory, openHistoryReader, openOrderedHistory, openValueOmissionReader, reopenColumnHistory, restoreOrderedHistory,
  type Checkpoint, type ColumnHistoryReader, type DashboardJoinHost, type DashboardJoinOptions, type EarlierReaderRecords,
  type OrderedHistory, type OrderedHistoryRestoreOptions, type ReaderStore,
} from '../index.js';
import { digest } from './journal.js';
import { earlierCheckpoint, earlierFormat, earlierKey, respelledKey, STORED_KEY_STARTS } from './earlierSpelling.fixture.js';

const identity = { stream: 'records', generation: 'one', dataRevision: 'data' };
const create = () => buildDashboard(makeDashboardDef()).createSession();
const DOORS = ['ordinary', 'native-match', 'native-undo', 'native-link', 'value-omission'] as const;
type Door = (typeof DOORS)[number];

const WAITING = 'This history was restored from a checkpoint written before reader keys were spelled as this release spells them, ' +
  'and the host has not said what became of the reader records stored under the earlier keys. ' +
  'A reader opened now would look under the new spelling, find nothing and deliver every act again, ' +
  'so no reader is opened and the store is not read. Restore the checkpoint again and say it once, ' +
  'in the options of `restoreOrderedHistory` or the last argument of `reopenColumnHistory`. ' +
  "Say `earlierReaderRecords: 'moved'` when the stored keys were respelled as the table \"Stored reader keys\" in CHANGELOG.md of this package says, " +
  'or when the store keeps one record per connection and ignores its key. ' +
  "Say `earlierReaderRecords: 'dropped'` when the stored reader records were deleted and every receiver was emptied, " +
  'so that each reader starts from the first act.';
const NOT_NEEDED = '`earlierReaderRecords` was given, and this checkpoint already names its reader records as viz.acts version 1, the ones this release reads. ' +
  'The statement belongs only to a checkpoint written before reader keys had this spelling. Restore this one without it.';
const NEW_HISTORY = '`earlierReaderRecords` was given for a new history, and a new history has no earlier reader records. Open it without the option.';
const OTHER_VALUE = "`earlierReaderRecords` is 'moved' or 'dropped', and another value was given. " +
  'Say \'moved\' when the stored keys were respelled as the table "Stored reader keys" in CHANGELOG.md of this package says, ' +
  "or 'dropped' when the stored reader records were deleted and every receiver was emptied.";
const NO_STORE = "This door was given no reader store. A reader keeps its position in the host's store. " +
  'Give it an object with a `transaction(key, apply)` method.';
const UNREAD = 'This checkpoint names reader records that this release does not read. This release reads viz.acts version 1.';

/** A host's durable side: reader positions, receipts and one inbox per receiver, with a count of store transactions. */
function durable() {
  const states = new Map<string, unknown>(), receipts = new Map<string, unknown>();
  const inboxes = new Map<Door, Map<string, string>>(DOORS.map(door => [door, new Map()]));
  const counted = { transactions: 0 };
  const store: ReaderStore = {
    transaction(key, apply) {
      counted.transactions++;
      return apply({
        read: () => structuredClone(states.get(key)) as never, write: state => { states.set(key, structuredClone(state)); },
        accepted: id => structuredClone(receipts.get(JSON.stringify([key, id]))) as never,
        rememberAcceptance: (id, receipt) => { receipts.set(JSON.stringify([key, id]), structuredClone(receipt)); },
      });
    },
  };
  /** Every stored key through one spelling rule: the reader store's keys and the receipts the host filed under them. */
  function respell(rule: (key: string) => string) {
    for (const [key, state] of [...states]) { states.delete(key); states.set(rule(key), state); }
    for (const [composite, receipt] of [...receipts]) {
      const [key, id] = JSON.parse(composite) as [string, string];
      receipts.delete(composite); receipts.set(JSON.stringify([rule(key), id]), receipt);
    }
  }
  const snapshot = () => JSON.stringify([[...states], [...receipts]]);
  return { store, states, receipts, inboxes, counted, respell, snapshot };
}
type Durable = ReturnType<typeof durable>;

async function selects(history: OrderedHistory, count: number) {
  for (let index = 0; index < count; index++) {
    const reply = await history.session.dispatch({
      verb: 'select', viewId: 'bar', field: 'category', value: index % 2 ? 'Formal' : 'Casual',
      cause: { requestedBy: 'user', computedBy: 'user' },
    });
    expect(reply.ok).toBe(true);
  }
}

/** Opens one door of the reader on a history. `format` is how the host names the receiver format. */
function open(door: Door, history: OrderedHistory, host: Durable, store: ReaderStore = host.store, format: string = door) {
  const grant = { session: history.session, reader: 'reader', revision: 'policy', proofIdentity: 'proof', allows: () => true,
    discloseNativeUndo: true as const, decide: () => ({ act: true, value: true, marker: true } as const) };
  if (door === 'ordinary') return openHistoryReader(history, store, () => grant);
  const receiver = {}, inbox = host.inboxes.get(door)!;
  const consumer = { format, version: 1, receiver, inboxId: 'inbox', currentReceiver: () => receiver,
    hasApplied: (id: string, body: string) => inbox.get(id) === body, openPartition: () => true } as never;
  return door === 'value-omission' ? openValueOmissionReader(history, store, () => grant, consumer)
    : openHistoryReader(history, store, () => grant, undefined, consumer);
}

/** Delivers the next page through a door and accepts it. Returns the delivery and the IDs of its acts. */
function deliver(door: Door, reader: ReturnType<typeof open>, host: Durable) {
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue()!;
  const body = reader.page(id);
  host.inboxes.get(door)!.set(id, body);
  expect(reader.accept(id)).toBe('accepted');
  return { id, acts: (JSON.parse(body) as { acts: { id: string }[] }).acts.map(act => act.id) };
}

const first20 = Array.from({ length: 20 }, (_, index) => `s${index + 1}`);

/**
 * A host of the release before: 22 acts, the first page of 20 accepted through every door, then a checkpoint.
 * `current` leaves it as this release writes it.
 */
async function hostBefore(spelling: 'earlier' | 'current' = 'earlier') {
  const history = openOrderedHistory(create(), identity, { nativeUndo: true });
  await selects(history, 22);
  const host = durable();
  const accepted = new Map<Door, string>();
  for (const door of DOORS) {
    const page = deliver(door, open(door, history, host), host);
    expect(page.acts).toEqual(first20);
    accepted.set(door, page.id);
  }
  const written = await history.checkpoint();
  if (spelling === 'current') return { host, accepted, checkpoint: written };
  host.respell(earlierKey);
  expect([...host.states.keys()].map(key => STORED_KEY_STARTS.findIndex(([earlier]) => key.startsWith(earlier)))).toEqual([0, 1, 2, 3, 4]);
  return { host, accepted, checkpoint: await earlierCheckpoint(written) };
}

const restore = (checkpoint: Checkpoint, statement?: unknown) => restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256,
  { nativeUndo: true, ...(statement === undefined ? {} : { earlierReaderRecords: statement as EarlierReaderRecords }) });

describe('a new history and a checkpoint of this release need no statement', () => {
  it('opens every door on a new history, and refuses the statement in words when the history is opened', async () => {
    const history = openOrderedHistory(create(), identity, { nativeUndo: true });
    await selects(history, 2);
    const host = durable();
    for (const door of DOORS) expect(deliver(door, open(door, history, host), host).acts).toEqual(['s1', 's2']);
    for (const statement of ['moved', 'dropped', 'kept']) {
      expect(() => openOrderedHistory(create(), identity, { earlierReaderRecords: statement } as never)).toThrow(NEW_HISTORY);
    }
    // Following the advice opens.
    expect(openOrderedHistory(create(), identity, {}).length).toBe(0);
  });

  it('names the reader records in the body it writes, restores it, and continues every reader with the owed acts', async () => {
    const { host, accepted, checkpoint } = await hostBefore('current');
    expect(JSON.parse(checkpoint.body).readerRecords).toEqual({ name: 'viz.acts', version: 1 });
    const history = await restore(checkpoint);
    for (const door of DOORS) {
      const reader = open(door, history, host);
      expect(reader.accept(accepted.get(door)!)).toBe('accepted');
      expect(deliver(door, reader, host).acts).toEqual(['s21', 's22']);
    }
  });

  it.each(['moved', 'dropped', 'kept'])('refuses the statement %s on a checkpoint of this release, in words', async statement => {
    const { checkpoint } = await hostBefore('current');
    await expect(restore(checkpoint, statement)).rejects.toThrow(NOT_NEEDED);
    // Following the advice restores.
    expect((await restore(checkpoint)).length).toBe(22);
  });
});

describe('an earlier checkpoint waits for the host to say what became of its reader records', () => {
  it.each(DOORS)('refuses the %s door in words, and neither calls the store nor changes it', async door => {
    const { host, checkpoint } = await hostBefore();
    const history = await restore(checkpoint);
    expect(history.length).toBe(22);
    const before = host.snapshot();
    host.counted.transactions = 0;
    expect(() => open(door, history, host)).toThrow(WAITING);
    // A store that throws on any use proves the door never reaches it.
    const untouchable = { transaction: () => { throw new Error('the store was called'); } } as ReaderStore;
    expect(() => open(door, history, host, untouchable)).toThrow(WAITING);
    expect(host.counted.transactions).toBe(0);
    expect(host.snapshot()).toBe(before);
  });

  it.each(DOORS)("continues the %s door after 'moved' and the respelling the table gives: exactly the owed acts, and the earlier acceptance", async door => {
    const { host, accepted, checkpoint } = await hostBefore();
    host.respell(respelledKey);
    const history = await restore(checkpoint, 'moved');
    const reader = open(door, history, host);
    expect(reader.accept(accepted.get(door)!)).toBe('accepted');
    expect(deliver(door, reader, host).acts).toEqual(['s21', 's22']);
  });

  it("continues after 'moved' on a store that keeps one record for its connection and ignores the key", async () => {
    const history = openOrderedHistory(create(), identity, { nativeUndo: true });
    await selects(history, 22);
    const host = durable();
    let state: unknown;
    const receipts = new Map<string, unknown>();
    const perConnection: ReaderStore = { transaction: (_key, apply) => apply({
      read: () => state as never, write: next => { state = next; },
      accepted: id => receipts.get(id) as never, rememberAcceptance: (id, receipt) => { receipts.set(id, receipt); },
    }) };
    const earlier = deliver('ordinary', open('ordinary', history, host, perConnection), host);
    const restored = await restore(await earlierCheckpoint(await history.checkpoint()), 'moved');
    const reader = open('ordinary', restored, host, perConnection);
    expect(reader.accept(earlier.id)).toBe('accepted');
    expect(deliver('ordinary', reader, host).acts).toEqual(['s21', 's22']);
  });

  it.each(DOORS)("delivers from the first act through the %s door when the host says 'moved' and did not respell its keys", async door => {
    const { host, accepted, checkpoint } = await hostBefore();
    const kept = new Map(host.states);
    const history = await restore(checkpoint, 'moved');
    const reader = open(door, history, host);
    // The earlier record is still there and nothing reads it: the statement was false.
    expect(reader.accept(accepted.get(door)!)).toBe('unavailable');
    expect(deliver(door, reader, host).acts).toEqual(first20);
    for (const [key, state] of kept) expect(host.states.get(key)).toEqual(state);
    expect(host.states.size).toBe(kept.size + 1);
  });

  it.each(DOORS)("starts the %s door from the first act after 'dropped'", async door => {
    const { host, checkpoint } = await hostBefore();
    // What the host did before saying so: deleted the reader records and emptied each receiver.
    host.states.clear(); host.receipts.clear();
    for (const inbox of host.inboxes.values()) inbox.clear();
    const history = await restore(checkpoint, 'dropped');
    expect(deliver(door, open(door, history, host), host).acts).toEqual(first20);
  });

  it('keeps waiting through a checkpoint taken without a statement, and stops once the statement is made', async () => {
    const { host, accepted, checkpoint } = await hostBefore();
    const waiting = await restore(checkpoint);
    await selects(waiting, 1);
    const again = await waiting.checkpoint();
    expect(Object.hasOwn(JSON.parse(again.body), 'readerRecords')).toBe(false);
    const stillWaiting = await restore(again);
    expect(stillWaiting.length).toBe(23);
    expect(() => open('ordinary', stillWaiting, host)).toThrow(WAITING);

    host.respell(respelledKey);
    const stated = await restore(again, 'moved');
    const reader = open('ordinary', stated, host);
    expect(reader.accept(accepted.get('ordinary')!)).toBe('accepted');
    // The stored window ends at the 22 acts it froze. The act appended while waiting is the next window.
    expect(deliver('ordinary', reader, host).acts).toEqual(['s21', 's22']);
    expect(deliver('ordinary', reader, host).acts).toEqual(['s23']);

    // The next checkpoint names its records: it needs no statement, and refuses one.
    const named = await stated.checkpoint();
    expect(JSON.parse(named.body).readerRecords).toEqual({ name: 'viz.acts', version: 1 });
    const plain = await restore(named);
    await selects(plain, 1);
    expect(deliver('ordinary', open('ordinary', plain, host), host).acts).toEqual(['s24']);
    await expect(restore(named, 'moved')).rejects.toThrow(NOT_NEEDED);
  });

  it.each([['kept'], [true], [null], ['MOVED'], [1]])('refuses the value %j in words, and takes either word after it', async value => {
    const { checkpoint } = await hostBefore();
    await expect(restore(checkpoint, value)).rejects.toThrow(OTHER_VALUE);
    expect((await restore(checkpoint, 'moved')).length).toBe(22);
    expect((await restore(checkpoint, 'dropped')).length).toBe(22);
  });

  it.each([
    ['a later version', { name: 'viz.acts', version: 2 }],
    ['another name', { name: 'viz.reader', version: 1 }],
    ['no version', { name: 'viz.acts' }],
    ['a bare name', 'viz.acts'],
    ['null', null],
  ])('refuses a checkpoint that names %s, in words that say what this release reads', async (_case, readerRecords) => {
    const { checkpoint } = await hostBefore('current');
    const body = JSON.stringify({ ...JSON.parse(checkpoint.body), readerRecords });
    const other = { body, sha256: await digest(body) };
    await expect(restore(other)).rejects.toThrow(UNREAD);
    await expect(restore(other, 'moved')).rejects.toThrow(UNREAD);
  });
});

describe('a receiver under its earlier format name', () => {
  it.each(DOORS.filter(door => door !== 'ordinary'))('%s is refused in words by its door', async door => {
    const history = openOrderedHistory(create(), identity, { nativeUndo: true });
    expect(() => open(door, history, durable(), undefined, earlierFormat(door))).toThrow("This door does not write the receiver's format.");
  });
});

const columnDefinition = (): DashboardDef => ({
  data: { cases: { key: 'id', rows: [{ id: 'case-a', category: 'A' }, { id: 'case-b', category: 'B' }],
    columns: { id: { role: 'identifier' }, category: { role: 'dimension' } } } },
  actors: { incidents: { actor: 'user', label: 'Incidents' } },
  encodings: [{ viewId: 'incidents', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
  defaultTable: 'cases',
});

describe('column history', () => {
  const column = { stream: 'column-records', generation: 'one', dataRevision: 'rows' };
  const grant = { reader: 'fixture', revision: 'policy', proofIdentity: 'approved', allows: () => true };

  /** Two acts delivered and accepted, a third appended, then the capsule: one act is owed. */
  async function columnBefore() {
    const host = durable();
    const options: ColumnHistoryReader = { store: host.store, current: () => grant };
    const owner = openColumnHistory(columnDefinition(), column, options);
    await owner.select('category', 'A'); await owner.select('category', 'B');
    expect(await owner.qualify()).toBe('ready');
    const id = (await owner.issue()) as string;
    expect(JSON.parse((await owner.page(id)) as string).acts).toHaveLength(2);
    expect(await owner.accept(id)).toBe('accepted');
    await owner.select('category', 'A');
    const capsule = await earlierCheckpoint((await owner.checkpoint()) as Checkpoint);
    host.respell(earlierKey);
    return { host, options, accepted: id, capsule };
  }
  async function owed(owner: Awaited<ReturnType<typeof reopenColumnHistory>>) {
    expect(await owner.qualify()).toBe('ready');
    return (JSON.parse((await owner.page((await owner.issue()) as string)) as string) as { acts: { id: string }[] }).acts.map(act => act.id);
  }

  it('opens a new column history with no statement to make', async () => {
    const host = durable();
    const owner = openColumnHistory(columnDefinition(), column, { store: host.store, current: () => grant });
    await owner.select('category', 'A');
    expect(await owed(owner as never)).toEqual(['s1']);
  });

  it('refuses to reopen an earlier capsule in words, and neither calls the store nor changes it', async () => {
    const { host, options, capsule } = await columnBefore();
    const before = host.snapshot();
    host.counted.transactions = 0;
    await expect(reopenColumnHistory(columnDefinition(), column, options, capsule)).rejects.toThrow(WAITING);
    expect(host.counted.transactions).toBe(0);
    expect(host.snapshot()).toBe(before);
  });

  it("reopens after 'moved' and the respelling, delivers the one owed act and recovers the earlier acceptance", async () => {
    const { host, options, accepted, capsule } = await columnBefore();
    host.respell(respelledKey);
    const owner = await reopenColumnHistory(columnDefinition(), column, options, capsule, { earlierReaderRecords: 'moved' });
    expect(await owner.accept(accepted)).toBe('accepted');
    expect(await owed(owner)).toEqual(['s3']);
    // Its next capsule names the records and reopens with no statement; the statement is then refused.
    const named = (await owner.checkpoint()) as Checkpoint;
    expect(await owed(await reopenColumnHistory(columnDefinition(), column, options, named))).toEqual(['s3']);
    await expect(reopenColumnHistory(columnDefinition(), column, options, named, { earlierReaderRecords: 'moved' })).rejects.toThrow(NOT_NEEDED);
  });

  it("starts from the first act after 'dropped', and refuses another value in words", async () => {
    const { host, options, capsule } = await columnBefore();
    host.states.clear(); host.receipts.clear();
    const owner = await reopenColumnHistory(columnDefinition(), column, options, capsule, { earlierReaderRecords: 'dropped' });
    expect(await owed(owner)).toEqual(['s1', 's2', 's3']);
    await expect(reopenColumnHistory(columnDefinition(), column, options, capsule, { earlierReaderRecords: 'kept' as never }))
      .rejects.toThrow(OTHER_VALUE);
  });

  it('refuses a column history that is given no reader store, in words, at open and at reopen', async () => {
    const noStore = { current: () => grant } as unknown as ColumnHistoryReader;
    expect(() => openColumnHistory(columnDefinition(), column, noStore)).toThrow(NO_STORE);
    const host = durable();
    const owner = openColumnHistory(columnDefinition(), column, { store: host.store, current: () => grant });
    await owner.select('category', 'A');
    const capsule = (await owner.checkpoint()) as Checkpoint;
    await expect(reopenColumnHistory(columnDefinition(), column, noStore, capsule)).rejects.toThrow(NO_STORE);
    // The sentence's advice, followed: the same capsule reopens with a store that has a `transaction` method.
    expect(await owed(await reopenColumnHistory(columnDefinition(), column, { store: host.store, current: () => grant }, capsule))).toEqual(['s1']);
  });
});

describe('the recipe a refusal points to', () => {
  it('is printed in CHANGELOG.md under the title the sentences name, one row for each earlier key start', () => {
    const changelog = readFileSync(new URL('../../../CHANGELOG.md', import.meta.url), 'utf8');
    const unreleased = changelog.slice(changelog.indexOf('## Unreleased'), changelog.indexOf('\n## ', changelog.indexOf('## Unreleased') + 1));
    expect(WAITING).toContain('the table "Stored reader keys" in CHANGELOG.md of this package');
    expect(unreleased).toContain('**Stored reader keys.**');
    const rows = unreleased.split('\n').filter(line => line.trimStart().startsWith('|'));
    expect(STORED_KEY_STARTS).toHaveLength(5);
    for (const [earlier, current] of STORED_KEY_STARTS) {
      expect(rows.filter(row => row.includes('| `' + earlier + '` | `' + current + '` |'))).toHaveLength(1);
    }
  });
});

describe('a typed host is asked for nothing', () => {
  it('compiles with a store of one method and with no option at any restore door', () => {
    // The whole store contract. A field beyond it does not compile.
    const store: ReaderStore = { transaction: (_key, apply) => apply({ read: () => undefined, write() {}, accepted: () => undefined, rememberAcceptance() {} }) };
    // @ts-expect-error the store declares nothing about its records
    const declared: ReaderStore = { transaction: store.transaction, holds: { name: 'viz.acts', version: 1 } };
    // Every restore door takes no statement: the option is optional, and so is the last argument.
    const none: OrderedHistoryRestoreOptions = {};
    const four: (definition: DashboardDef, stream: typeof identity, options: ColumnHistoryReader, capsule: Checkpoint) => unknown = reopenColumnHistory;
    const host = {} as DashboardJoinHost, checkpoint = {} as Checkpoint, definition = columnDefinition();
    const join: DashboardJoinOptions = { mode: 'reopen-source', definition, identity, host, checkpoint };
    // The statement is one of two words, and at a dashboard join the one word `moved`.
    const moved: OrderedHistoryRestoreOptions = { earlierReaderRecords: 'moved' };
    const dropped: OrderedHistoryRestoreOptions = { earlierReaderRecords: 'dropped' };
    // @ts-expect-error another word is not a statement
    const kept: OrderedHistoryRestoreOptions = { earlierReaderRecords: 'kept' };
    // @ts-expect-error a dashboard join has no start from the first act
    const joinDropped: DashboardJoinOptions = { mode: 'reopen-source', definition, identity, host, checkpoint, earlierReaderRecords: 'dropped' };
    // @ts-expect-error a new join source has no earlier reader records
    const created: DashboardJoinOptions = { mode: 'create-source', definition, identity, host, inboxId: 'inbox', earlierReaderRecords: 'moved' };
    expect([declared, none, four, join, moved, dropped, kept, joinDropped, created]).toHaveLength(9);
  });
});
