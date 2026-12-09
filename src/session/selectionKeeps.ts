/**
 * HOW MANY ROWS EACH SELECTION KEEPS ON ITS OWN — `activeSelections[i].keeps`,
 * worked out only when the caller asks (`OverviewOptions.selectionCounts`;
 * `viz.whats_here` always asks, the screen's adapter does not).
 *
 * ONE LAW. Over the table the selection's view draws (`tableFor`: a layer's
 * own, the default table for a view), the rows that match this one clause,
 * every other selection ignored, of the rows of that table. Both numbers are
 * the session's one count (`session.ts` · `selectedCount`, the count
 * `selectedRowCount` is), once with the clause and once with none, so the
 * clause is read by the engine that reads every other clause: a missing value
 * is counted as that engine counts it, and an interval end as the one range
 * reader reads it. Nothing here combines clauses or reads a row.
 *
 * NO KIND IS LEFT OUT BY KIND. A point, a match (and its exclude), an
 * interval, a cell and a neighbourhood are each one clause the engine counts.
 * A selection has no `keeps` only where the count cannot be read, and then it
 * says why under `keepsNotJudged`, in the words `guardNotJudged` uses:
 *
 *   - `data-replaced` / `version-unknown` / `version-incomparable` — behind
 *     the head, the table's rows here are not the rows the position's commit
 *     saw (`./positionRows.ts`), so the engine is not asked;
 *   - `count-refused` — the engine could not count (no engine for the table
 *     here, or it refused the read, as it does for a clause on a column the
 *     table no longer has);
 *   - `changed-while-counted` — the selection at this address was made,
 *     changed or replaced while the counts were out, so no count is for the
 *     clause now in force (the next read counts it).
 *
 * COST. One count per active selection, and one count of the whole table per
 * table those selections draw, per overview that asks. Nothing is kept
 * between overviews.
 */
import type { PredicateClause } from '../data/index.js';
import type { DataReason } from './positionRows.js';
import type { KeepsNotJudged, SelectionKeeps } from './types.js';

/** One selection's answer: the count, or why there is none. */
export type KeepsAnswer =
  | { readonly keeps: SelectionKeeps }
  | { readonly keepsNotJudged: KeepsNotJudged };

/** What a count may ask of the session: the table an address draws, whether that table's rows here can be judged, and the one count. */
export interface KeepsPort {
  tableOf(viewId: string): string;
  /** Why this table's rows at the cursor are not the rows its commit saw; `undefined` when they are. */
  unread(table: string): DataReason | undefined;
  /** The rows the clauses keep together (none = the whole table), or `null` when the engine could not count. */
  count(table: string, clauses: readonly PredicateClause[]): Promise<number | null>;
}

/** One selection's answer, tied to the clause it was counted for: a reader attaches it only to that clause. */
export interface CountedSelection {
  readonly clause: PredicateClause;
  readonly answer: KeepsAnswer;
}

/**
 * Each selection's own count, in the order given. The whole-table count is
 * asked once per table and shared. Each answer carries the clause it was
 * counted for, so a selection that changed while the counts were out is not
 * handed another clause's number.
 */
export async function keepsOf(selections: Iterable<readonly [string, PredicateClause]>, port: KeepsPort): Promise<ReadonlyMap<string, CountedSelection>> {
  const totals = new Map<string, Promise<number | null>>();
  const out = new Map<string, CountedSelection>();
  for (const [viewId, clause] of [...selections]) {
    const table = port.tableOf(viewId);
    const unread = port.unread(table);
    if (unread !== undefined) {
      out.set(viewId, { clause, answer: { keepsNotJudged: unread } });
      continue;
    }
    let total = totals.get(table);
    if (total === undefined) {
      total = port.count(table, []);
      totals.set(table, total);
    }
    const [rows, of] = await Promise.all([port.count(table, [clause]), total]);
    out.set(viewId, { clause, answer: rows === null || of === null ? { keepsNotJudged: 'count-refused' } : { keeps: { table, rows, of } } });
  }
  return out;
}

/**
 * The keys one `activeSelections` row carries. `undefined` counts (none was
 * asked for): neither key. Its answer when it was counted for this very
 * clause; else `changed-while-counted`, because the selection at this
 * address moved while the counts were out — so a row that was asked for
 * always carries exactly one of the two keys.
 */
export function keepsFragment(counted: ReadonlyMap<string, CountedSelection> | undefined, viewId: string, clause: PredicateClause): KeepsAnswer | Record<string, never> {
  if (counted === undefined) return {};
  const entry = counted.get(viewId);
  return entry !== undefined && entry.clause === clause ? entry.answer : { keepsNotJudged: 'changed-while-counted' };
}
