import type { PredicateClause, Row } from '../../../data/index.js';
import { clausesReaching, unjudgeableColumn } from '../../clausesReaching.js';
import type { ReachingClause } from '../../types.js';
import type { LiveSession } from '../state.js';
import { allRows } from './engine.js';
import { effectiveColumnsOf } from './columns.js';
import { sessionPlace, tableFor } from './views.js';
import { labelledFrom, travelledSets } from '../relations/resolve.js';
import { currentGraph } from './graph.js';

/** A pick that applies to one table: the clause that a read there asks its engine, and the commit that landed it. */
export interface PickOn {
  readonly clause: PredicateClause;
  readonly commit: string;
}

/**
 * The live clauses a count or a window over `table` may apply, each with its
 * commit. WHY: a view declares no table, so its clause was always applied to
 * whichever table was asked (the single-default-table limit, kept
 * byte-for-byte); a layer's clause names ITS table's columns — applied to
 * another it would be an unknown column, not a filter.
 *
 * The two come from one place because `why` names the picks an answer was
 * computed under. A pick that this rule leaves out shaped nothing here, and
 * naming it would credit a brush the rows never saw.
 */
export async function picksOn(session: LiveSession, table: string): Promise<readonly PickOn[]> {
  return judged(session, table, reachingOn(session, table), ({ clause }) => clause);
}

/** The clauses of {@link picksOn}, for a read that answers no `why`. */
export async function clausesOn(session: LiveSession, table: string): Promise<PredicateClause[]> {
  return judgeableOn(session, table, reachingOn(session, table).map(({ clause }) => clause));
}

/** Every live clause whose place reaches the table, whether or not the table can judge it. The two live maps are written together. */
function reachingOn(session: LiveSession, table: string): PickOn[] {
  return [...session.activeFilters].filter(([from]) => clauseReaches(session, from, table)).map(([from, clause]) => ({ clause, commit: session.activeFilterCommits.get(from)! }));
}

/**
 * The clauses reaching `table` that it can JUDGE — the same narrowing for live counts, claims and comparisons.
 * A comparison resolves column names at each recorded tip, even when the cursor is elsewhere.
 */
export function judgeableOn(session: LiveSession, table: string, reaching: PredicateClause[], at?: string): Promise<PredicateClause[]> {
  return judged(session, table, reaching, (clause) => clause, at);
}

/** …for whatever holds a clause. What it answers needs no step after it: acts that start together land in the order in which these reads end. */
async function judged<T>(session: LiveSession, table: string, reaching: T[], clauseOf: (one: T) => PredicateClause, at?: string): Promise<T[]> {
  if (reaching.length === 0) return reaching; // nothing to judge, so nothing to ask the table about
  // LAW 2, from the ONE owner (`../../clausesReaching.ts` · `unjudgeableColumn`): a
  // clause naming a column this table does not have is not a claim about these
  // rows, and handing it to an engine refuses the WHOLE read.
  const cols = await effectiveColumnsOf(session, table, at);
  // a table an engine could not DESCRIBE proves nothing about what it lacks, so
  // nothing is narrowed on that ignorance — the read that follows files the
  // authoritative `needs-backend-data` refusal for the same failure.
  if ('rejected' in cols) return reaching;
  const names = new Set(cols.map((c) => c.name));
  return reaching.filter((one) => unjudgeableColumn(clauseOf(one), names) === undefined);
}

/** THE per-table rule itself, named once: a view's clause reaches every table; a LAYER's reaches only its own. */
export function clauseReaches(session: LiveSession, viewId: string, table: string): boolean {
  return sessionPlace(session, viewId)?.layer === undefined || tableFor(session, viewId) === table;
}

/**
 * Rows under the current selection (across all views). A pure best-effort
 * PROJECTION: a rejecting backend yields `[]` (the authoritative
 * `needs-backend-data` gap is filed at the request boundary, not here — a
 * projection called by `overview()` must not spam the ledger).
 */
export async function selectedRows(session: LiveSession, table = session.defaultTable): Promise<readonly Row[]> {
  const rows = await allRows(session, table, await clausesOn(session, table));
  return 'rejected' in rows ? [] : rows;
}

export function clausesFor(session: LiveSession, viewId: string): readonly ReachingClause[] {
  const graph = currentGraph(session);
  return labelledFrom(session, clausesReaching({ viewId, graph, live: session.activeFilters, cleared: session.clearedFilters, travelled: travelledSets(session, graph) }));
}
