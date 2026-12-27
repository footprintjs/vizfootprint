/** AN ANALYSIS AS A DEVELOPER WRITES IT: a flowchart, what goes into it and how its answer is read out of the run. */
import type { FlowChart, RuntimeSnapshot } from 'footprintjs';
import type { ColumnInfo, NamedColumn } from '../../data/types.js';
import type { AnalysisKind, InputBinding, RelatedRows } from './declared.js';
import type { AnalysisOutput, AnalysisResult, DegenerateResult, HonestyDecl } from './output.js';

// ── The test declaration (required iff kind==='test'). ────────────────────────

export interface TestContext<I> {
  readonly snapshot: RuntimeSnapshot;
  readonly input: I;
  readonly output: AnalysisOutput;
}

export interface TestDecl<I = unknown> {
  /** Human-facing statistic name (inert; e.g. 'pearson-r'). */
  readonly statistic: string;
  /**
   * The caller-supplied p-value judge. L3 NEVER computes a p-value itself
   * (SPEC §5 non-goal: "the package brings the machinery, the consumer brings
   * the judge"). Must return a value in [0,1].
   */
  pValue(ctx: TestContext<I>): number;
  /** Optional provenance branch stamped on the emitted HypothesisRecord (R8). */
  readonly branchId?: string;
}

// ── The analysis definition + module. ─────────────────────────────────────────

export interface ReadContext<I> {
  readonly snapshot: RuntimeSnapshot;
  readonly input: I;
}

/**
 * A declared analysis. The DECLARATIVE fields are schema-validated and inert
 * (R12); the functions are developer-authored (never a model-supplied code
 * string). `build` returns a footprintjs flowchart re-run per invocation.
 */
export interface AnalysisDef<I = unknown, O extends AnalysisOutput = AnalysisOutput> {
  /** Stable id — also the emitted HypothesisRecord.hypothesisId. Inert string. */
  readonly id: string;
  readonly kind: AnalysisKind;
  /**
   * Which columns/params the analysis reads ON THE TABLE IT RUNS OVER (docs +
   * slice read-set hint). The columns of a `reads` table are NOT declared here
   * — only that table's NAME is, in `reads`, and the session's provenance
   * carries its selection commits.
   */
  readonly inputs: readonly InputBinding[];
  /**
   * The tables this analysis reads BESIDE the one it runs over — a layout on
   * `nodes` that needs `edges`, an analysis on `edges` that needs `nodes`.
   *
   * Declarative and inert here; the permission is asked for at the door. A
   * table named here must be a declared table AND joined to the analysis's own
   * table by a declared relation, in either direction — the relation IS the
   * permission (`../../def/README.md`, "Relations"), and `declareAnalysis` refuses
   * in a sentence when there is none. Absent means what it always meant: the
   * analysis reads one table.
   */
  readonly reads?: readonly string[];
  /** The output CHANNEL this analysis re-enters through (R11 discriminant). */
  readonly produces: O['as'];
  /** Refuse provider-capped input before running an analysis that claims population completeness. */
  readonly requiresCompleteInput?: boolean;
  /** Build the footprintjs flowchart. Developer function — NOT a model code string. */
  build(): FlowChart;
  /**
   * Map the caller's input to the flowchart run payload. `related` carries the
   * rows of every table `reads` names and of no other — `{}` for the analyses
   * that name none, which is why the parameter can simply be ignored by all of
   * them. A declared name is always present here: `run` refuses the invocation
   * that did not bring it, so `related[name] ?? []` reads an EMPTY table, never
   * a missing one.
   */
  toRunInput(input: I, related: RelatedRows): unknown;
  /** Extract the typed, value-bearing output from the finished run's snapshot. */
  readOutput(ctx: ReadContext<I>): AnalysisResult<O>;
  /** Pre-run honesty gate (R14): short-circuits BEFORE the chart runs on degenerate input. */
  precheck?(input: I): DegenerateResult | undefined;
  /**
   * Judge this analysis against the TABLE it is about to read, before a row
   * moves — one sentence per problem, an empty list for "nothing to say", and
   * never a throw.
   *
   * `precheck` is the other pre-run gate and answers a different question: it
   * sees the ROWS and reports a degenerate FIT (R14 honesty), which lands
   * nothing and says nothing beyond the flag. This one sees only the table's
   * COLUMNS — their names and the types the engine settled on — and reports
   * that the analysis was declared over something this table does not have. A
   * refusal, in words, before the act exists; the session files it as an
   * ordinary `guard-failed` gap and lands no commit.
   *
   * Optional, and almost every analysis wants nothing here: an analysis a
   * developer wrote names its columns in TypeScript and is judged when the
   * dashboard is built. The one that needs it is the one whose read-set was
   * typed in by a person (`formulaAnalysis`).
   */
  judgeTable?(table: string, columns: readonly ColumnInfo[]): readonly string[];
  /**
   * {@link judgeTable}'s twin, asked once for each table `reads` names. A table without rows may show no columns: the
   * names its definition declares stand in without a `type`, and the list is empty when there are none (`../README.md`).
   */
  judgeRelated?(table: string, columns: readonly NamedColumn[]): readonly string[];
  /**
   * Which gap taxonomy this analysis's own refusals belong to.
   *
   * Inert data, and the only thing an analysis may say about the LEDGER: the
   * session reads it when it files a refusal about this analysis, so a declared
   * column's refusals land as `derive-invalid` / `derive-source-refused` rather
   * than the general `guard-failed` / `needs-backend-data`. An agent that gets
   * one back can tell "edit the tree" from "open the source" without reading
   * the sentence.
   *
   * Absent — every hand-written analysis — means the general codes, which is
   * what every analysis in this folder still files. A word this session does
   * not know is the general codes too: the def is a boundary, and a taxonomy
   * nobody can file is not one.
   */
  readonly refusalTaxonomy?: 'derive';
  /** Required iff kind==='test' (validated): statistic + caller-supplied p-value (R6). */
  readonly test?: TestDecl<I>;
  /** Optional honesty declaration (R14). */
  readonly honesty?: HonestyDecl;
}
