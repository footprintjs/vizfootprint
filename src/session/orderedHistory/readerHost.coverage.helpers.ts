/**
 * The host that the reader-records tests share: its durable side, the five
 * reader doors opened through the public API, a host as the release before
 * left it, and the sentences the doors say.
 */
import { expect } from 'vitest';
import { buildDashboard } from '../../def/index.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import {
  openHistoryReader, openOrderedHistory, openValueOmissionReader, restoreOrderedHistory,
  type Checkpoint, type EarlierReaderRecords, type OrderedHistory, type ReaderStore,
} from '../index.js';
import { earlierCheckpoint, earlierKey, STORED_KEY_STARTS } from './earlierSpelling.fixture.js';

export const identity = { stream: 'records', generation: 'one', dataRevision: 'data' };
export const create = () => buildDashboard(makeDashboardDef()).createSession();
export const DOORS = ['ordinary', 'native-match', 'native-undo', 'native-link', 'value-omission'] as const;
export type Door = (typeof DOORS)[number];

export const WAITING = 'This history was restored from a checkpoint written before reader keys were spelled as this release spells them, ' +
  'and the host has not said what became of the reader records stored under the earlier keys. ' +
  'A reader opened now would look under the new spelling, find nothing and deliver every act again, ' +
  'so no reader is opened and the store is not read. Restore the checkpoint again and say it once, ' +
  'in the options of `restoreOrderedHistory` or the last argument of `reopenColumnHistory`. ' +
  "Say `earlierReaderRecords: 'moved'` when the stored keys were respelled as the table \"Stored reader keys\" in CHANGELOG.md of this package says, " +
  'or when the store keeps one record per connection and ignores its key. ' +
  "Say `earlierReaderRecords: 'dropped'` when the stored reader records were deleted and every receiver was emptied, " +
  'so that each reader starts from the first act.';
export const NOT_NEEDED = '`earlierReaderRecords` was given, and this checkpoint already names its reader records as viz.acts version 1, the ones this release reads. ' +
  'The statement belongs only to a checkpoint written before reader keys had this spelling. Restore this one without it.';
export const NEW_HISTORY = '`earlierReaderRecords` was given for a new history, and a new history has no earlier reader records. Open it without the option.';
export const OTHER_VALUE = "`earlierReaderRecords` is 'moved' or 'dropped', and another value was given. " +
  'Say \'moved\' when the stored keys were respelled as the table "Stored reader keys" in CHANGELOG.md of this package says, ' +
  "or 'dropped' when the stored reader records were deleted and every receiver was emptied.";
export const NO_STORE = "This door was given no reader store. A reader keeps its position in the host's store. " +
  'Give it an object with a `transaction(key, apply)` method.';
export const UNREAD = 'This checkpoint names reader records that this release does not read. This release reads viz.acts version 1.';

/** A host's durable side: reader positions, receipts and one inbox per receiver, with a count of store transactions. */
export function durable() {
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
export type Durable = ReturnType<typeof durable>;

export async function selects(history: OrderedHistory, count: number) {
  for (let index = 0; index < count; index++) {
    const reply = await history.session.dispatch({
      verb: 'select', viewId: 'bar', field: 'category', value: index % 2 ? 'Formal' : 'Casual',
      cause: { requestedBy: 'user', computedBy: 'user' },
    });
    expect(reply.ok).toBe(true);
  }
}

/** Opens one door of the reader on a history. `format` is how the host names the receiver format. */
export function open(door: Door, history: OrderedHistory, host: Durable, store: ReaderStore = host.store, format: string = door) {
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
export function deliver(door: Door, reader: ReturnType<typeof open>, host: Durable) {
  expect(reader.qualify()).toBe('ready');
  const id = reader.issue()!;
  const body = reader.page(id);
  host.inboxes.get(door)!.set(id, body);
  expect(reader.accept(id)).toBe('accepted');
  return { id, acts: (JSON.parse(body) as { acts: { id: string }[] }).acts.map(act => act.id) };
}

export const first20 = Array.from({ length: 20 }, (_, index) => `s${index + 1}`);

/**
 * A host of the release before: 22 acts, the first page of 20 accepted through every door, then a checkpoint.
 * `current` leaves it as this release writes it.
 */
export async function hostBefore(spelling: 'earlier' | 'current' = 'earlier') {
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

export const restore = (checkpoint: Checkpoint, statement?: unknown) => restoreOrderedHistory(create, identity, checkpoint.body, checkpoint.sha256,
  { nativeUndo: true, ...(statement === undefined ? {} : { earlierReaderRecords: statement as EarlierReaderRecords }) });
