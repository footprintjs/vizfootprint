import { guardReasonOf } from '../adapter/notJudged.js';
import type { NotCheckedReason } from 'vizfootprint/prose';

/** Shared wording for recorded claim checks, data-version reports and minimum-count guards. */
export const REASON_WORDS: Readonly<Record<NotCheckedReason | 'count-refused' | 'unstated', string>> = {
  limit: 'more claims than one read checks',
  'data-replaced': 'the data was replaced since this point',
  'version-incomparable': 'a version was named with the 3.x check and cannot be compared',
  'version-unknown': 'this point does not record which data it saw',
  'count-refused': 'the rows could not be counted',
  unstated: 'reason not stated',
  computed: 'it counts a computed table or column',
  unreadable: 'the count could not be read',
  'claim-not-read': 'the claim is not in a form the library reads',
  'table-missing': 'the table it counts is not held, or not named',
  'relation-filter': 'a filter reaches the table through a relation',
};

/**
 * THE ONE SENTENCE for a version stamp named with the 3.x check: it cannot be
 * compared with a version of today's rule, so nothing is judged. The commit log
 * says it of a table or a resource a commit was stamped with, and the picture
 * panel of the resource it drew — one owner, so the words cannot drift apart.
 */
export function notJudgedWords(noun: 'Table' | 'Resource', name: string): string {
  return `${noun} ${name}: named with the 3.x check, not comparable (not judged)`;
}

/** Describe a minimum-count guard, including a reason supplied by an untyped host. */
export function guardWords(reason: unknown): string {
  return REASON_WORDS[guardReasonOf(reason)];
}
