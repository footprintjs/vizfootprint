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
 * | a bare value (`'moved'`, `true`, a list) in place of the options, or of column history's last argument | refused in words: the statement is a field of an object | - |
 * | `null` in place of the options of a new history | read as no options: the history opens | - |
 * | a statement among column history's reader options | refused in words at open (a new history) and at reopen (say it as the last argument) | - |
 * | a copy of an earlier column capsule (spread, through JSON, frozen) | - | refused as the capsule itself; the store is not called |
 * | a typed host | nothing forces a value: the store is `{ transaction }` and the option is optional (compile probe at the end) | - |
 *
 * The dashboard join's cases are in `test/dashboard-join/earlierKeys.mjs`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DashboardDef } from '../../def/index.js';
import {
  openColumnHistory, openOrderedHistory, reopenColumnHistory, restoreOrderedHistory,
  type Checkpoint, type ColumnHistoryReader, type DashboardJoinHost, type DashboardJoinOptions,
  type OrderedHistoryRestoreOptions, type ReaderStore,
} from '../index.js';
import { digest } from './journal.js';
import { earlierCheckpoint, earlierFormat, earlierKey, respelledKey, STORED_KEY_STARTS } from './earlierSpelling.fixture.js';
import {
  create, deliver, DOORS, durable, first20, hostBefore, identity, open, restore, selects,
  NEW_HISTORY, NO_STORE, NOT_NEEDED, OTHER_VALUE, UNREAD, WAITING,
} from './readerHost.coverage.helpers.js';

const bareValue = (where: string) => where + ' an object, and a bare value was given in its place, so nothing was read from it. ' +
  'A statement about earlier reader records is the field `earlierReaderRecords` of that object.';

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

describe('a statement given as a bare value is never left unread', () => {
  it.each([['moved'], ['dropped'], [true], [1], [['moved']]])('refuses %j in place of the options in words, at restore and at open', async bare => {
    const { host, checkpoint } = await hostBefore();
    await expect(restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256, bare as never))
      .rejects.toThrow(bareValue('The options of `restoreOrderedHistory` are'));
    expect(() => openOrderedHistory(create(), identity, bare as never)).toThrow(bareValue('The options of `openOrderedHistory` are'));
    // The sentence's advice, followed: the statement as the field of an object. The keys were respelled first.
    host.respell(respelledKey);
    const history = await restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256, { nativeUndo: true, earlierReaderRecords: 'moved' });
    expect(deliver('ordinary', open('ordinary', history, host), host).acts).toEqual(['s21', 's22']);
  });

  it('reads `null` in place of the options as no options: a new history opens', () => {
    expect(openOrderedHistory(create(), identity, null as never).length).toBe(0);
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

  it.each([
    ['a spread copy of the capsule', (capsule: Checkpoint) => ({ ...capsule })],
    ['a copy made through JSON', (capsule: Checkpoint) => JSON.parse(JSON.stringify(capsule)) as Checkpoint],
    ['a frozen copy', (capsule: Checkpoint) => Object.freeze({ body: capsule.body, sha256: capsule.sha256 })],
  ])('refuses %s as it refuses the capsule itself: the wait is in the capsule\'s body', async (_what, copy) => {
    const { host, options, capsule } = await columnBefore();
    const before = host.snapshot();
    host.counted.transactions = 0;
    await expect(reopenColumnHistory(columnDefinition(), column, options, copy(capsule))).rejects.toThrow(WAITING);
    expect(host.counted.transactions).toBe(0);
    expect(host.snapshot()).toBe(before);
  });

  it.each([['moved'], ['dropped'], [true], [1], [['moved']]])('refuses the bare value %j given as the last argument in words, and takes the object after it', async bare => {
    const { host, options, capsule } = await columnBefore();
    host.counted.transactions = 0;
    await expect(reopenColumnHistory(columnDefinition(), column, options, capsule, bare as never)).rejects.toThrow(bareValue('The last argument of `reopenColumnHistory` is'));
    expect(host.counted.transactions).toBe(0);
    host.respell(respelledKey);
    // The sentence's advice, followed: the statement as the field of an object.
    expect(await owed(await reopenColumnHistory(columnDefinition(), column, options, capsule, { earlierReaderRecords: 'moved' }))).toEqual(['s3']);
  });

  it('refuses a statement put among the reader options in words, at open and at reopen, and takes it as the last argument', async () => {
    const { host, options, capsule } = await columnBefore();
    const among = { ...options, earlierReaderRecords: 'moved' } as ColumnHistoryReader;
    host.counted.transactions = 0;
    expect(() => openColumnHistory(columnDefinition(), column, among)).toThrow(NEW_HISTORY);
    await expect(reopenColumnHistory(columnDefinition(), column, among, capsule)).rejects.toThrow(
      '`earlierReaderRecords` was given among the reader options of `reopenColumnHistory`, where it is not read. ' +
      'Say it as the field `earlierReaderRecords` of an object given as the last argument.');
    expect(host.counted.transactions).toBe(0);
    host.respell(respelledKey);
    expect(await owed(await reopenColumnHistory(columnDefinition(), column, options, capsule, { earlierReaderRecords: 'moved' }))).toEqual(['s3']);
    // A new column history, opened without the option as the sentence says.
    expect(typeof openColumnHistory(columnDefinition(), column, options).select).toBe('function');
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
    // The table is found by its title, printed once, whatever heading its section has (`## Unreleased`, then a release's).
    const title = '**Stored reader keys.**';
    expect(changelog.split(title)).toHaveLength(2);
    const at = changelog.indexOf(title);
    const section = changelog.slice(changelog.lastIndexOf('\n## ', at) + 1, changelog.indexOf('\n## ', at));
    expect(WAITING).toContain('the table "Stored reader keys" in CHANGELOG.md of this package');
    expect(section.startsWith('## ')).toBe(true);
    const rows = section.split('\n').filter(line => line.trimStart().startsWith('|'));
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
    // @ts-expect-error a dashboard join takes only 'moved'
    const joinDropped: DashboardJoinOptions = { mode: 'reopen-source', definition, identity, host, checkpoint, earlierReaderRecords: 'dropped' };
    // @ts-expect-error a new join source has no earlier reader records
    const created: DashboardJoinOptions = { mode: 'create-source', definition, identity, host, inboxId: 'inbox', earlierReaderRecords: 'moved' };
    expect([declared, none, four, join, moved, dropped, kept, joinDropped, created]).toHaveLength(9);
  });
});
