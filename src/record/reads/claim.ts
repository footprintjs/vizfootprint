import { storedClaimReadable } from '../../prose/claim.js';
import type { ProseRef } from '../../prose/types.js';
import { tableKey } from '../keys.js';
import { pickThen, rowsThen } from '../unknown.js';
import type { Used } from './used.js';

/**
 * A NUMBER OF ROWS THAT WORDS STATE OF A STEP THEY NAME. It counts under every pick that was in force there (`../../prose/claim.ts`),
 * so the words stand on those picks too, and on the step that had made the rows of the table, where one had.
 */
export function readClaim(used: Used, cited: ProseRef, text: string | undefined): void {
  const { dashboard: { tables, defaultTable }, standing } = used;
  const ref = { ...cited };
  // a number that no session reads says nothing more than the step it is about, and so does one about a step of another path
  if (!storedClaimReadable(ref, text) || standing.keysOf(ref.commit) === undefined) return;
  const { commit, claim } = ref;
  const table = claim.table ?? (tables.length > 1 ? undefined : defaultTable);
  if (table === undefined) return;
  for (const { key, viewId } of standing.picksAfter(commit)) {
    if (standing.stoodSince(commit, key)) used.key(key);
    else if (!standing.keysOf(commit)!.includes(key)) used.open(pickThen(commit, viewId), 'silent'); // of its own pick the step itself says it
  }
  if (standing.stoodSince(commit, tableKey(table))) used.table(table);
  else used.open(rowsThen(commit, table), 'silent');
}
