/** AN ANALYSIS AS A DEVELOPER WRITES IT: a flowchart, what goes into it and how its answer is read out of the run. */
import type { FlowChart, RuntimeSnapshot } from 'footprintjs';
import type { AnalysisKind, RelatedRows } from '../../analysis/types/declared.js';
import type { AnalysisFacts } from '../../analysis/types/facts.js';
import type { AnalysisModule, AnalysisRunResult, RunAnalysisOptions } from '../../analysis/types/module.js';
import type { AnalysisOutput, AnalysisResult, DegenerateResult } from '../../analysis/types/output.js';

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
 * An analysis of your own, for `defineAnalysis`. What it says of itself is checked and never run as code (R12). Its
 * functions are the developer's. `build` returns a footprintjs flowchart, and each run gets an executor of its own.
 */
export interface AnalysisDef<I = unknown, O extends AnalysisOutput = AnalysisOutput> extends AnalysisFacts<O> {
  /** Stable id — also the emitted HypothesisRecord.hypothesisId. Inert string. */
  readonly id: string;
  readonly kind: AnalysisKind;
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
  /** Required iff kind==='test' (validated): statistic + caller-supplied p-value (R6). */
  readonly test?: TestDecl<I>;
}

/** What `defineAnalysis` makes: a module whose definition can be read back, and whose run hands over its whole record too. */
export interface DefinedAnalysis<I = unknown, O extends AnalysisOutput = AnalysisOutput> extends AnalysisModule<I, O> {
  readonly def: AnalysisDef<I, O>;
  run(input: I, opts?: RunAnalysisOptions): Promise<RecordedRun<O>>;
}

/** One run, with its record. */
export interface RecordedRun<O extends AnalysisOutput = AnalysisOutput> extends AnalysisRunResult<O> {
  /** The record of the flowchart, for whoever runs an analysis by hand: a session reads `trace`. ABSENT where `trace` is. */
  readonly snapshot?: RuntimeSnapshot;
}
