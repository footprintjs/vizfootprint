/** WHAT AN ANALYSIS SAYS IT IS AND READS: its kind, the columns, and the tables beside its own. */
import type { Row } from '../../data/types.js';

/**
 * `'test'` arms L4's online-FDR stepper (R6/R7); `'transform'` is FDR-exempt.
 *
 * The array is the source, and the type is derived from it — the same shape
 * `OUTPUT_CHANNELS` has, and for the same reason: a hand-copied `Set` of
 * literals in the validator has no relationship to the union, so a name added
 * to one and not the other type-checks clean and then refuses at runtime.
 */
export const ANALYSIS_KINDS = ['test', 'transform'] as const;
export type AnalysisKind = (typeof ANALYSIS_KINDS)[number];

// ── The declarative read-set (feeds sliceForKey + docs). ──────────────────────

/**
 * The inert role labels, as a value so the validator cannot drift from the type.
 *
 * `'identifier'` names the column rows are IDENTIFIED by — a node key, an edge
 * endpoint — and is the data layer's own word (`ColumnRole`, `../../data/types.ts`).
 * It is NOT `'group'`: a graph reader reads "group" as a clustered layout keyed
 * by that column, and a node key groups nothing.
 */
export const INPUT_ROLES = ['x', 'y', 'group', 'measure', 'value', 'param', 'identifier'] as const;
export type InputRole = (typeof INPUT_ROLES)[number];

export interface InputBinding {
  /** The data-space column / param the analysis reads. */
  readonly column: string;
  /** Inert role label. */
  readonly role?: InputRole;
}

// ── The tables an analysis reads BESIDE its own. ──────────────────────────────

/**
 * The rows of every table a def `reads`, keyed by table name — read at the
 * cursor, one entry per name. A table the def did not name is not in here.
 *
 * A table it DID name is here whenever the session resolved the rows — that
 * holds on both of `declareAnalysis`'s paths, the one that queries the data
 * space and the one where the caller brought its own `input` — because a
 * backend that refused a related table stops the whole act, so there is no
 * empty stand-in for a table that could not be read.
 *
 * The direct caller keeps the same promise or is refused: `run` narrows what it
 * is handed to the names the def declared, and REFUSES in a sentence when one of
 * them arrived with no rows — `{}` reaching a def that named `reads` would be an
 * edgeless graph laid out as a success, and half an input is not an input (R14).
 */
export type RelatedRows = Readonly<Record<string, readonly Row[]>>;

/**
 * The rows one invocation of an analysis runs over: its OWN table's rows, and
 * the related tables it declared. The session resolves this — one query per
 * table, at the cursor, with derived columns visible under their logical names
 * — and hands the two halves on: `rows` to `run`, `related` beside it.
 *
 * The two halves are NOT read under the same clauses. A columns-channel
 * analysis reads its own table WHOLE, because the values it materializes have
 * to align to the row order the table already has; a related table is read
 * under the clauses that reach IT (`clausesOn`), never the own table's. So
 * filtering the nodes view can turn brought-over values into misses while the
 * edge rows stay complete — that is the rule, not a bug.
 *
 * NOT `toRunInput`'s payload, despite the neighbouring name: this is the shape a
 * session RESOLVES and then takes apart into `run(rows, { related })`. No def
 * ever receives one whole.
 */
export interface AnalysisRunInput {
  readonly rows: readonly Row[];
  readonly related: RelatedRows;
}

/** Nothing was read beside the own table. The shared empty — frozen, so no caller can grow one. */
export const NO_RELATED_ROWS: RelatedRows = Object.freeze({});
