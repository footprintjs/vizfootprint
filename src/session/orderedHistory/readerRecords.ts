import { ACTS_RECORDS } from '../formatNames.js';

/**
 * Which reader records belong to a history, and what a host says about the
 * ones it stored before reader keys had this release's spelling.
 *
 * A reader's position is found only under the exact key it was stored under,
 * and a key holds the history's lineage, which only a checkpoint carries from
 * one process to the next. So the checkpoint is where the answer lives: its
 * body names the reader records stored for its history (`readerRecords`, the
 * name and version from `formatNames.ts`). A body without that field was
 * written before the field existed, under the earlier key spelling.
 */
export type EarlierReaderRecords = 'moved' | 'dropped';

export interface EarlierReaderRecordsStatement {
  /**
   * Said once, when restoring a checkpoint written before reader keys were
   * spelled as this release spells them. Until it is said, no reader opens on
   * the restored history, and a checkpoint taken from it needs the statement
   * again.
   *
   * - `'moved'`: the stored reader records are where this release looks. Either
   *   the host respelled every stored key as the table "Stored reader keys" in
   *   CHANGELOG.md says, or its store keeps one record per connection and
   *   ignores the key. Each reader continues from its stored position.
   * - `'dropped'`: the stored reader records are gone and every receiver was
   *   emptied. Each reader starts from the first act.
   *
   * The library cannot check either statement: it finds a record only by its
   * key. A host that says `'moved'` and did not respell its keys gets readers
   * that find nothing and deliver every act again, from the first one.
   *
   * It is refused on a new history, on a checkpoint that already names its
   * reader records, and with any other value, so it cannot be left in the code.
   */
  readonly earlierReaderRecords?: EarlierReaderRecords;
}

const reads = `${ACTS_RECORDS.name} version ${ACTS_RECORDS.version}`;
const RECIPE = 'the table "Stored reader keys" in CHANGELOG.md of this package';
const MOVED = "`earlierReaderRecords: 'moved'`";
const DROPPED = "`earlierReaderRecords: 'dropped'`";

const waiting =
  'This history was restored from a checkpoint written before reader keys were spelled as this release spells them, ' +
  'and the host has not said what became of the reader records stored under the earlier keys. ' +
  'A reader opened now would look under the new spelling, find nothing and deliver every act again, ' +
  'so no reader is opened and the store is not read. Restore the checkpoint again and say it once, ' +
  'in the options of `restoreOrderedHistory` or the last argument of `reopenColumnHistory`. ' +
  `Say ${MOVED} when the stored keys were respelled as ${RECIPE} says, ` +
  'or when the store keeps one record per connection and ignores its key. ' +
  `Say ${DROPPED} when the stored reader records were deleted and every receiver was emptied, ` +
  'so that each reader starts from the first act.';
const notNeeded =
  `\`earlierReaderRecords\` was given, and this checkpoint already names its reader records as ${reads}, the ones this release reads. ` +
  'The statement belongs only to a checkpoint written before reader keys had this spelling. Restore this one without it.';
const newHistory =
  '`earlierReaderRecords` was given for a new history, and a new history has no earlier reader records. Open it without the option.';
const otherValue =
  "`earlierReaderRecords` is 'moved' or 'dropped', and another value was given. " +
  `Say 'moved' when the stored keys were respelled as ${RECIPE} says, ` +
  "or 'dropped' when the stored reader records were deleted and every receiver was emptied.";
const unread =
  `This checkpoint names reader records that this release does not read. This release reads ${reads}.`;

export type ReaderRecordsRuling = 'ready' | 'waiting' | 'unread' | 'not-needed' | 'other-value';

/**
 * The one rule for a checkpoint body and the host's statement. `ready`: readers
 * may open. `waiting`: an earlier checkpoint and no statement yet. The other
 * three are refused at restore, each with its sentence in `RESTORE_REFUSALS`.
 */
export function ruleReaderRecords(body: { readonly readerRecords?: unknown }, statement: unknown): ReaderRecordsRuling {
  const earlier = !Object.hasOwn(body, 'readerRecords');
  const records = body.readerRecords as { readonly name?: unknown; readonly version?: unknown } | null | undefined;
  if (!earlier && (records?.name !== ACTS_RECORDS.name || records.version !== ACTS_RECORDS.version)) return 'unread';
  if (statement === undefined) return earlier ? 'waiting' : 'ready';
  if (!earlier) return 'not-needed';
  return statement === 'moved' || statement === 'dropped' ? 'ready' : 'other-value';
}

export const RESTORE_REFUSALS = Object.freeze({ unread, 'not-needed': notNeeded, 'other-value': otherValue });
export const NEW_HISTORY_REFUSAL = newHistory;
export const STORED_KEYS_RECIPE = RECIPE;

/** A new history has nothing stored before it: the statement is refused there. */
export function refuseStatementOnNewHistory(options: object | undefined): void {
  if (options && (options as EarlierReaderRecordsStatement).earlierReaderRecords !== undefined) throw new Error(newHistory);
}

const histories = new WeakSet<object>();

/** Marks a history restored from an earlier checkpoint without the host's statement. */
export function awaitStatement(history: object): void { histories.add(history); }

/** Why no reader may open on this history yet, or undefined. Asked by every door that takes a history and a reader store. */
export function waitingRefusal(history: object): string | undefined {
  return histories.has(history) ? waiting : undefined;
}
