/**
 * A CHECK A NOTE ALREADY CARRIES, as the editor opens it: whether a save can
 * keep it, and when it cannot, why, so the cell can say so BEFORE any save.
 * Saving an opened note unchanged sends the same text and refs, except a
 * check the door refuses, which the cell names first (`./NumberChecks.tsx`).
 *
 * Judged as the door judges (`vizfootprint/prose` · `storedClaimReadable`,
 * `judgeClaim`), from what the adapter carries: a claim is made about a
 * commit, names a table the dashboard holds (or none when it holds one), and
 * the words state its value. A claim whose shape the door does not admit
 * never reaches the cell as a claim (`../adapter/proseRefs.ts`); the read's
 * `claim-not-read` says one was there.
 */
import { spanDigitsAgree } from 'vizfootprint/prose';
import type { ProseRefView } from '../adapter/types.js';

/** Why a stored check cannot be kept as it is. */
export type StoredCheckFault =
  | { readonly kind: 'target'; readonly value: number; readonly target: 'bookmark' | 'saved selection' }
  | { readonly kind: 'no-table'; readonly value: number }
  | { readonly kind: 'table-gone'; readonly value: number; readonly table: string }
  | { readonly kind: 'mismatch'; readonly value: number }
  | { readonly kind: 'unreadable' };

/**
 * The fault in a stored ref's check against these words, or undefined when
 * the door would keep it (or there is none). `tables` = the tables the
 * dashboard holds at the cursor; absent = not known, and the table is not
 * judged here (the save's answer says).
 */
export function storedCheckFault(ref: ProseRefView, words: string, tables?: readonly string[]): StoredCheckFault | undefined {
  const claim = ref.claim;
  if (claim === undefined) return ref.check?.reason === 'claim-not-read' ? { kind: 'unreadable' } : undefined;
  if (ref.commit === undefined) return { kind: 'target', value: claim.value, target: ref.bookmark !== undefined ? 'bookmark' : 'saved selection' };
  if (tables !== undefined && claim.table !== undefined && !tables.includes(claim.table)) return { kind: 'table-gone', value: claim.value, table: claim.table };
  if (tables !== undefined && claim.table === undefined && tables.length > 1) return { kind: 'no-table', value: claim.value };
  return spanDigitsAgree(words, claim.value) ? undefined : { kind: 'mismatch', value: claim.value };
}
