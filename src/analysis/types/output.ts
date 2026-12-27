/** WHAT AN ANALYSIS ANSWERS: its four channels, and how it says that there is no honest answer. */
import type { ColumnMeaning, DataProviderRejection } from '../../data/types.js';

// ── The R11 output vocabulary. NEVER a row-id list (R11 forbids it). ──────────

/**
 * What a produced column is DECLARED as — the one type vocabulary the columns
 * channel and the table channel share.
 *
 * `boolean`, `date` and `unknown` joined the three arithmetic words when the
 * derive grammar landed (`../../calculations/derived/analysis.ts`): a declared column's type is
 * COMPUTED from the op table at declaration, so a column of ISO date strings
 * or of true/false has a type arithmetic could never produce — and one whose
 * act was replayed rather than re-judged says `unknown` rather than a type
 * tallied from its values. An aggregate's measures carry the same words
 * (`../../calculations/derived/aggregate.ts`), which is why the table's schema speaks them too.
 */
export type OutputColumnType = 'int' | 'float' | 'string' | 'boolean' | 'date' | 'unknown';

/**
 * ONE COLUMN AN ACT LANDS, as the act declares it — its type, and what it
 * MEANS ({@link ColumnMeaning}: a role, a scale, a label, a unit).
 *
 * ── WHY AN ACT SPEAKS AT ALL ───────────────────────────────────────────────
 * A declared table's column says what it IS; a landed column used to say only
 * its type, so its role and its scale were inferred downstream from that type
 * — and the inference is wrong for the commonest interesting case. A RANK is
 * an integer and is not a magnitude (rank 6 is not six times rank 1), so
 * `scaleOfType` reads it `continuous` and every channel that takes distinct
 * values refuses it BY NAME. The only repairs available were a hand-written
 * `ColumnDecl` in the def, about a column the def does not own, or a widened
 * house rule. See `../README.md`.
 *
 * ── THE SHAPE ──────────────────────────────────────────────────────────────
 * `type` STAYS REQUIRED and is unchanged — the shape vocabulary
 * ({@link OutputColumnType}) is not this field's question, and every act
 * written before this existed is still exactly this type. Everything else is
 * optional and ABSENT rather than defaulted: an act that says nothing has
 * claimed nothing and is read exactly as it was, because a default would be
 * the library guessing, which is the thing the declaration exists to stop.
 *
 * NOT A SECOND VOCABULARY: the words are {@link ColumnMeaning}'s, which
 * is also what a def states (`ColumnDecl`, `../../encoding/types.ts`). The `type`
 * field is the only place the two differ, and it differs because it must — a
 * def states a data-layer `ColumnType` and may omit it; an act states its own
 * finer one (`int` apart from `float`) and always has.
 *
 * `type` IS NOT A FACET. The value of `type` here never becomes the column's
 * charted type: the values landed, the store read them, and that reading is
 * what the encoding plane sees. Only the {@link ColumnMeaning} words
 * travel.
 */
export interface OutputColumn extends ColumnMeaning {
  /** What the column it wrote is DECLARED as ({@link OutputColumnType}). */
  readonly type: OutputColumnType;
}

/** A materialized column set (e.g. adds `cluster_id : int`). Re-enters as a predicate. */
export interface ColumnsOutput {
  readonly as: 'columns';
  readonly table: string;
  /** What each column it wrote is, as the act declares it ({@link OutputColumn}). */
  readonly columns: Record<string, OutputColumn>;
}
/**
 * A fitted LINE layer — today's only geometry: slope + intercept over a domain.
 * Selects NO rows — no clause. When a second shape lands (a hull, a contour),
 * `features` becomes a discriminated union and this sentence grows with it; a
 * doc naming shapes the type refuses is a promise nobody can keep.
 */
export interface GeometryOutput {
  readonly as: 'geometry';
  readonly layer: string;
  readonly features: {
    readonly slope: number;
    readonly intercept: number;
    readonly domain: readonly [number, number];
  };
}
/** A single scalar (e.g. a correlation coefficient). */
export interface ScalarOutput {
  readonly as: 'scalar';
  readonly name: string;
  readonly value: number | string | boolean;
}
/** A new queryable summary table. Filterable by ordinary predicates — no new verb. */
export interface TableOutput {
  readonly as: 'table';
  readonly name: string;
  readonly schema: Record<string, OutputColumnType>;
  readonly rows: ReadonlyArray<Record<string, unknown>>;
}
export type AnalysisOutput = ColumnsOutput | GeometryOutput | ScalarOutput | TableOutput;

/** The `as` discriminants — the closed channel set (R11). */
export const OUTPUT_CHANNELS = ['columns', 'geometry', 'scalar', 'table'] as const;
export type OutputChannel = (typeof OUTPUT_CHANNELS)[number];

// ── Honesty (R14): a typed degenerate flag, never a fabricated fit. ───────────

/**
 * The rows were read and nothing honest can be said of them as a fit or a
 * test: no fit came of them (a line through one point, fewer than two nodes to
 * lay out), or a fit came but no p-value exists for it, so it is NOT TESTED (a
 * correlation over fewer than three rows, or a host's own judge answering
 * `undefined`, such as a minimum-rows policy). `missing` says which.
 */
export interface DegenerateResult {
  readonly ok: false;
  readonly reason: 'degenerate-fit';
  readonly n: number;
  readonly fitDegenerate: true;
  /**
   * What is missing: `'fit'`, no honest fit came of the rows; `'p-value'`, the
   * fit was computed (a correlation's r) but no p-value exists for it, so the
   * pair is not tested. Absent where a result does not say, which means the fit.
   */
  readonly missing?: 'fit' | 'p-value';
}

/**
 * The rows could not be READ: the parent table's engine refused, so nothing
 * was computed and nothing lands. The third outcome, distinct from the other
 * two — a degenerate result means the rows were read and no honest fit came
 * of them; a refusal means the act was never performed. The session files
 * this as `derive-source-refused`, carrying the engine's own rejection
 * verbatim rather than a fabricated degenerate flag.
 */
export interface UnavailableResult {
  readonly ok: false;
  readonly reason: 'unavailable';
  readonly rejection: DataProviderRejection;
}

/**
 * A finished analysis: a typed output, an honest degenerate flag (R14), or the
 * rows it could not read. An EMPTY output — a table of zero rows, a column of
 * nothing but absences — is `ok: true`: an honest answer that LANDS, never a
 * degenerate one.
 */
export type AnalysisResult<O extends AnalysisOutput = AnalysisOutput> =
  | { readonly ok: true; readonly output: O }
  | DegenerateResult
  | UnavailableResult;

/** Declarative honesty envelope. Inert metadata; the guard lives in `precheck`/`readOutput`. */
export interface HonestyDecl {
  /** Minimum row count below which a fit is not trusted (R14 floor). */
  readonly minPoints?: number;
  /** Free-text rationale. Inert — never parsed or dispatched on. */
  readonly notes?: string;
}
