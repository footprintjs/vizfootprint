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
 * The shared rule for a checkpoint body and the host's statement. `ready`: readers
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

const misplaced =
  '`earlierReaderRecords` was given among the reader options of `reopenColumnHistory`, where it is not read. ' +
  'Say it as the field `earlierReaderRecords` of an object given as the last argument.';

/**
 * The statement in the object a host gave at a restore or open door. A bare
 * value in place of the object is refused in words, so that an untyped host's
 * statement is never left unread. `where` begins the sentence: it names the
 * argument, as in 'The options of `restoreOrderedHistory` are'.
 */
export function statementIn(given: unknown, where: string): unknown {
  if (given === undefined || given === null) return undefined;
  if (typeof given !== 'object' || Array.isArray(given)) {
    throw new Error(`${where} an object, and a bare value was given in its place, so nothing was read from it. ` +
      'A statement about earlier reader records is the field `earlierReaderRecords` of that object.');
  }
  return (given as EarlierReaderRecordsStatement).earlierReaderRecords;
}

/** The reader options of a column history carry no statement: one found there is refused in words, never left unread. */
export function refuseMisplacedStatement(readerOptions: unknown): void {
  if (statementIn(readerOptions, 'The reader options of `reopenColumnHistory` are') !== undefined) throw new Error(misplaced);
}

/** A new history has nothing stored before it: the statement is refused there. */
export function refuseStatementOnNewHistory(options: unknown, where: string): void {
  if (statementIn(options, where) !== undefined) throw new Error(newHistory);
}

const notMade =
  'What this door was given as its history has no `session` and `lineage` of a history this package opened or restored. ' +
  'It cannot tell which reader records were stored for such a history, so no reader is opened and the store is not read. ' +
  'Pass the history that `openOrderedHistory` or `restoreOrderedHistory` returned, or a view of it that forwards `session` and `lineage` unchanged.';

/**
 * For each session a history was made on: the lineage of that history, and
 * whether its reader records still wait for the host's statement.
 *
 * A reader door reads `session` and `lineage` from whatever it is given as
 * the history: the grant must name that very session, and the lineage is a
 * piece of every reader key. So the wait is kept with those two, and it
 * reaches the door through a copy, a proxy, an object that inherits from the
 * history, or a hand-written view that forwards its fields. A host cannot
 * write the pair down: only the journal names one here.
 */
const made = new WeakMap<object, Map<string, boolean>>();

/** Called by the journal for every history it makes. */
export function nameHistory(session: object, lineage: string, waiting: boolean): void {
  const lineages = made.get(session) ?? new Map<string, boolean>();
  made.set(session, lineages.set(lineage, waiting));
}

/**
 * Why no reader may open on what a door was given as its history, or undefined.
 * Asked first by every door that takes a history and a reader store. A view
 * this package cannot place is refused: the door denies by default.
 */
export function viewRefusal(view: unknown): string | undefined {
  const { session, lineage } = (view ?? {}) as { readonly session?: unknown; readonly lineage?: unknown };
  const waits = (typeof session === 'object' && session !== null ? made.get(session) : undefined)?.get(lineage as string);
  return waits === undefined ? notMade : waits ? waiting : undefined;
}
