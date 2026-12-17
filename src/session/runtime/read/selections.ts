import type { RelatedRows } from '../../../analysis/index.js';
import type { PredicateClause, Row } from '../../../data/index.js';
import { clausesReaching, unjudgeableColumn } from '../../clausesReaching.js';
import type { ReachingClause } from '../../types.js';
import type { LiveSession } from '../state.js';
import { allRows } from './engine.js';
import { effectiveColumnsOf } from './columns.js';
import { sessionPlace, tableFor } from './views.js';
import { labelledFrom, travelledSets } from '../relations/resolve.js';
import { currentGraph } from './graph.js';

/**
 * The live clauses a count or a window over `table` may apply. WHY: a view
 * declares no table, so its clause was always applied to whichever table was
 * asked (the single-default-table limit, kept byte-for-byte); a layer's
 * clause names ITS table's columns — applied to another it would be an
 * unknown column, not a filter.
 */
export async function clausesOn(session: LiveSession, table: string): Promise<PredicateClause[]> {
  return judgeableOn(session, table, [...session.activeFilters].filter(([from]) => clauseReaches(session, from, table)).map(([, clause]) => clause));
}

/**
 * The clauses reaching `table` that it can JUDGE — the same narrowing for live counts, claims and comparisons.
 * A comparison resolves column names at each recorded tip, even when the cursor is elsewhere.
 */
export async function judgeableOn(session: LiveSession, table: string, reaching: PredicateClause[], at?: string): Promise<PredicateClause[]> {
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
  return reaching.filter((c) => unjudgeableColumn(c, names) === undefined);
}

/** THE per-table rule itself, named once: a view's clause reaches every table; a LAYER's reaches only its own. */
export function clauseReaches(session: LiveSession, viewId: string, table: string): boolean {
  return sessionPlace(session, viewId)?.layer === undefined || tableFor(session, viewId) === table;
}

/**
 * The commits that landed the clauses `clausesOn` gives that table — the same
 * rule, answering in commit ids instead of clauses.
 *
 * WHY: a related table is read under ITS OWN clauses, so the provenance of an
 * act that read it must name those commits and no others. Asking
 * `activeFilterCommits` for everything would credit a brush on a third table
 * the analysis never saw.
 */
export function filterCommitsOn(session: LiveSession, table: string): string[] {
  return [...session.activeFilterCommits].filter(([from]) => clauseReaches(session, from, table)).map(([, commit]) => commit);
}

/** The selection commits that shaped the RELATED tables an act read — deduped, in table order. Both doors (`declareAnalysis`, `replay`) ask it. */
export function relatedSelectionCommitIds(session: LiveSession, related: RelatedRows): string[] {
  return [...new Set(Object.keys(related).flatMap((table) => filterCommitsOn(session, table)))];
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
