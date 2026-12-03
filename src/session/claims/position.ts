/**
 * CAN THIS POSITION BE READ AGAIN? A count at an old commit is only a reading
 * of the record when the rows under it are the rows that stood there. The
 * commit says which data version it was true of (`CommitRecord.data`) and,
 * for a growing source, which extent (`CommitRecord.extents`); this rule
 * compares them with the table now and answers a stand to read at, or the
 * reason it cannot. It never guesses: an unknown is a reason, never a number.
 */
import type { CommitRecord } from '../../log/index.js';
import { clauseFields, type PredicateClause } from '../../data/index.js';
import type { NotCheckedReason } from '../../prose/index.js';
import type { Stand, TableNow } from './port.js';

export function standAt(commit: CommitRecord, table: string, now: TableNow, clauses: readonly PredicateClause[]): Stand | { readonly reason: NotCheckedReason } {
  // rows or a column an act computed are resolved at the CURSOR's branch, never at an old position
  if (now.computed || clauses.some((c) => clauseFields(c).some((f) => now.derivedColumns.has(f)))) return { reason: 'computed' };
  const extent = commit.extents?.[table];
  const stand: Stand = { table, clauses, ...(extent !== undefined ? { extent } : {}) };
  const stamped = commit.data?.[table];
  // the same version — or none on either side: nothing versions the table, and its rows never move
  if (stamped === now.version) return stand;
  // a growing reading only appends (`../../def/growing.ts` refuses any other), so the recorded extent still names the same rows
  if (now.growing && extent !== undefined) return stand;
  return { reason: stamped === undefined ? 'version-unknown' : 'data-replaced' };
}
