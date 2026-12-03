/**
 * DOES A FILTER IN FORCE TRAVEL TO THIS TABLE? A clause travels a declared
 * relation exactly when its source's table is another table that a relation
 * joins to this one and this table cannot judge the clause itself — it lacks a
 * column the clause names (`session.ts` · `travelOf`: a consumer that has every
 * column takes the direct path). A chart on this table then applies the
 * travelled clause, while the claim reader's count does not, so the two counts
 * can differ and the count is not served as `holds` or `differs`.
 *
 * Asked with the session's own rules, never a copy of them: `relationPath`
 * (`../../links/reach.ts`) is the one finder of the relation between two
 * tables, the one that writes `LinkEdge.via` on an edge; `judgeable` is the
 * one narrowing both counts call (`session.ts` · `judgeableOn`). It is asked
 * of TABLES, not of the link graph's edges, so a table no view shows is judged
 * the same way, and so is a clause whose edge a `link` edit removed: wider
 * than the travel itself, never narrower (`./README.md`, "Limits").
 */
import { relationPath, type ReachRelation } from '../../links/index.js';
import type { PredicateClause } from '../../data/index.js';

/** A clause in force and the table its source reads. */
export interface ClauseSource {
  readonly table: string;
  readonly clause: PredicateClause;
}

export async function filterTravelsTo(
  table: string,
  sources: readonly ClauseSource[],
  relations: readonly ReachRelation[],
  judgeable: (table: string, clauses: readonly PredicateClause[]) => Promise<readonly PredicateClause[]>,
): Promise<boolean> {
  const across = sources.filter((s) => s.table !== table && relationPath(s.table, table, relations) !== undefined).map((s) => s.clause);
  if (across.length === 0) return false; // the common case: no engine is asked
  // a clause the table can judge is applied to it directly, by the chart and by the claim alike
  return (await judgeable(table, across)).length < across.length;
}
