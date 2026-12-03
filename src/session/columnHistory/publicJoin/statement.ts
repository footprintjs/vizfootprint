import { isReaderKey } from '../../orderedHistory/readerKey.js';
import { NEW_HISTORY_REFUSAL, RESTORE_REFUSALS, ruleReaderRecords, STORED_KEYS_RECIPE } from '../../orderedHistory/readerRecords.js';
import { nativeBody } from '../checkpoint.js';
import type { DashboardJoinOptions, DashboardJoinSelection } from './contract.js';

/**
 * What this door says in words about reader keys stored before this release.
 *
 * A dashboard join has one way forward where a reader door has two: the stored
 * keys are respelled and the host says `'moved'`. Its custody record names the
 * reader key, and this door takes no statement that the records were dropped.
 *
 * The door cannot check the statement. A source's position is only in the
 * reader store, so `'moved'` said while the store still has its earlier keys
 * opens a source whose reader finds no position and delivers every act again.
 * A successor in that state is `unavailable`: its position is in the custody
 * record's transition, and the store has to agree with it.
 */
const respell = `Respell every stored reader key as ${STORED_KEYS_RECIPE} says, wherever the host wrote one: ` +
  'the keys of the reader store, `key` inside each stored acceptance and each stored delivery, ' +
  '`readerKey` in the custody record, and the two reader keys in the `transition` of a successor.';
const waiting =
  'The checkpoint given to this dashboard join was written before reader keys were spelled as this release spells them, ' +
  'and the host has not said that its stored reader keys were respelled. ' +
  'No release wrote such a checkpoint for a dashboard join: only a build made from unreleased source did. ' +
  `${respell} Then open the join again with \`earlierReaderRecords: 'moved'\`. ` +
  'Until then the join is not opened, and neither the store nor the custody record is read.';
const onlyMoved =
  "`earlierReaderRecords` at a dashboard join is 'moved', and another value was given. " +
  `This door takes no statement that the stored reader records were dropped. ${respell} Then say 'moved'. ` +
  "Said while the reader store still has its earlier keys, 'moved' opens a source whose reader finds no position " +
  'and delivers every act again from the first one.';
const custodyKey =
  'The custody record of this stream names a reader key that is not spelled as this release spells reader keys, ' +
  `so this release cannot match it to a stored reader. ${respell}`;

/** Asked before the store or the custody record is read. The checkpoint is the caller's and not yet trusted: it is only read. */
export function statementRefusal(options: DashboardJoinOptions): string | undefined {
  const statement: unknown = (options as { readonly earlierReaderRecords?: unknown }).earlierReaderRecords;
  if (options.mode === 'create-source') return statement === undefined ? undefined : NEW_HISTORY_REFUSAL;
  const body = nativeBody(options.checkpoint);
  // A checkpoint that cannot be read is answered `unavailable` by the door, as before.
  if (!body) return undefined;
  const ruling = ruleReaderRecords(body, statement);
  if (ruling === 'waiting') return waiting;
  if (ruling === 'other-value' || (ruling === 'ready' && statement === 'dropped')) return onlyMoved;
  return ruling === 'ready' ? undefined : RESTORE_REFUSALS[ruling];
}

/** Asked once the custody record matches the caller's checkpoint and identity. */
export function custodyKeyRefusal(selection: DashboardJoinSelection): string | undefined {
  const keys = selection.kind === 'successor'
    ? [selection.readerKey, selection.transition.sourceReaderKey, selection.transition.targetReaderKey]
    : [selection.readerKey];
  return keys.every(isReaderKey) ? undefined : custodyKey;
}
