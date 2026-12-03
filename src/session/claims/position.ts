/**
 * CAN THIS POSITION BE READ AGAIN? A count at an old commit is only a reading
 * of the record when the rows under it are the rows that stood there. Whether
 * they are is the session's one rule (`../positionRows.ts` · `rowsAt`: the
 * commit's data version and extent against the table now), the same rule the
 * overview's counts and `viewQuery` ask. A claim adds one thing before it: a
 * table or column an act computed is resolved at the CURSOR's branch, never
 * at an old position. It never guesses: an unknown is a reason, never a number.
 */
import type { CommitRecord } from '../../log/index.js';
import { clauseFields, type PredicateClause } from '../../data/index.js';
import type { NotCheckedReason } from '../../prose/index.js';
import { rowsAt } from '../positionRows.js';
import type { Stand, TableNow } from './port.js';

export function standAt(commit: CommitRecord, table: string, now: TableNow, clauses: readonly PredicateClause[]): Stand | { readonly reason: NotCheckedReason } {
  // rows or a column an act computed are resolved at the CURSOR's branch, never at an old position
  if (now.computed || clauses.some((c) => clauseFields(c).some((f) => now.derivedColumns.has(f)))) return { reason: 'computed' };
  const rows = rowsAt(commit, table, now);
  return 'reason' in rows ? rows : { table, clauses, ...rows };
}
