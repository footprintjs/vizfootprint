import { NO_RELATED_ROWS, type AnalysisRunInput, type RelatedRows } from '../../../analysis/index.js';
import { copyRow, type Row } from '../../../data/index.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import type { LiveSession } from '../state.js';
import { allRows } from '../read/engine.js';
import { picksOn, type PickOn } from '../read/selections.js';

/** The picks an act's rows were read under, by the commits that landed them: each once, its own table's first. `why` names these and no others. */
export interface ReadUnder {
  readonly picks: readonly string[];
}

/** A table that is read whole is read under no pick. */
export const WHOLE: readonly PickOn[] = [];

/**
 * Resolve a declared analysis's input rows, surfacing a backend rejection
 * (R14) — and DETACHING them, which is the part that matters.
 *
 * This is the one place rows leave the engine for an analysis, so it is the
 * one place the detach law (`../../../detach/README.md`) has to be kept: **a reader
 * never holds the object the system is still using.** An analysis is a
 * reader, and the object it is handed does not stay in its hands — it goes to
 * footprintjs as a run input, and footprintjs COMMITS what it is given, which
 * freezes it. Handing over the provider's own row objects therefore froze the
 * table, and the next analysis to materialize a column into a row-layout
 * store found the rows unextensible:
 *
 *     analysis "f" ran, but writing column "twice" back into table "data"
 *     threw: Cannot add property twice@s2, object is not extensible
 *
 * The copy is here rather than in any one analysis, because a fix inside
 * `groupByAnalysis` would make that analysis safe and leave the door open for
 * the next one somebody writes. Every analysis is safe by construction now —
 * including one that does not exist yet — and none of them has to know.
 *
 * One row object per row, shallow: the failure was a write to the row itself,
 * and the CELLS are borrowed values the analyses only read (the reads-are-
 * borrowed-references rule, unchanged).
 */
export async function resolveAnalysisInput(session: LiveSession,
  producesColumns: boolean,
  table: string,
  reads: readonly string[] = [],
  requireComplete = false,
): Promise<(AnalysisRunInput & ReadUnder) | ReadRefusal> {
  // Columns-channel analyses run over the FULL table (materialized values must
  // align to the row order); every other channel runs over the selection — one query either way.
  // The selection is the clauses that REACH this table (`picksOn`), the rule every other own-table
  // read keeps: a layer's clause on another table names columns this table has not, and a provider
  // handed one refuses the read — reported as a degenerate fit, a claim about the data.
  const own = producesColumns ? WHOLE : await picksOn(session, table);
  const rows = await allRows(session, table, own.map(({ clause }) => clause), requireComplete);
  if ('rejected' in rows) return rows;
  const beside = await resolveRelatedRows(session, reads);
  if ('rejected' in beside) return beside;
  return { rows: rows.map(copyRow), related: beside.related, picks: [...new Set([...own.map(({ commit }) => commit), ...beside.picks])] };
}

/**
 * The rows of the tables an analysis declared it READS beside its own — one
 * query each, at the cursor, under that table's own clauses.
 *
 * The permission was granted at the door; this is the reading, and it holds
 * the own table's rules where they are the same rules: the query goes through
 * `ask`, so a derived column an earlier act landed is visible and wears its
 * logical name, and the rows are DETACHED, because they go to footprintjs as
 * a run input and footprintjs freezes what it is given. The clauses are the
 * one thing that cannot be borrowed: a related table is read under the
 * clauses that reach THAT table (`picksOn`), never another table's — the
 * own table's "whole table for a columns analysis" rule is about the rows
 * being WRITTEN back, and nothing is written back here.
 *
 * A backend that refuses one stops the whole act — the analysis asked for
 * those rows, and half an input is not an input (R14).
 */
export async function resolveRelatedRows(session: LiveSession, reads: readonly string[]): Promise<({ related: RelatedRows } & ReadUnder) | ReadRefusal> {
  if (reads.length === 0) return { related: NO_RELATED_ROWS, picks: [] };
  const related: Record<string, readonly Row[]> = {};
  const picks = new Set<string>();
  for (const table of reads) {
    const under = await picksOn(session, table);
    const rows = await allRows(session, table, under.map(({ clause }) => clause));
    // the refusal is carried WHOLE and only its sentence widened — the engine's own
    // rejection is what tells UNAVAILABLE from a judge's answer, and it is not this
    // door's to drop just because it is quoting the read one table along
    if ('rejected' in rows) return { ...rows, rejected: `related table "${table}": ${rows.rejected}` };
    related[table] = rows.map(copyRow);
    for (const { commit } of under) picks.add(commit);
  }
  return { related, picks: [...picks] };
}
