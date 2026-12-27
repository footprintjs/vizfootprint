/** AN ANALYSIS THAT CAN BE RUN, and what a run of it hands back. */
import type { RuntimeSnapshot } from 'footprintjs';
import type { HypothesisRecord } from '../../fdr/index.js';
import type { RunTrace } from '../../why/types.js';
import type { AnalysisKind, RelatedRows } from './declared.js';
import type { AnalysisDef } from './definition.js';
import type { AnalysisOutput, AnalysisResult } from './output.js';

/** Where a kind:'test' HypothesisRecord is emitted. L4 wiring is P3.4's job. */
export type HypothesisSink = (record: HypothesisRecord) => void;

export interface RunAnalysisOptions {
  /** Sink for the emitted HypothesisRecord (kind:'test' only). */
  readonly sink?: HypothesisSink;
  /** Logical arrival time stamped on the HypothesisRecord (monotone within a run). */
  readonly timestamp?: number;
  /**
   * The rows of the tables the def `reads`, resolved by the caller that has a
   * data space to read them from (the session). Absent is the one-table case —
   * `toRunInput` sees `{}`, which is what every one-table analysis already has;
   * absent for a def that DID name a table is a refusal, not an empty table
   * (`run` names the table it was handed no rows for). A name the def did not
   * declare is dropped: the door's permission was for the declared ones.
   */
  readonly related?: RelatedRows;
}

export interface AnalysisRunResult<O extends AnalysisOutput = AnalysisOutput> {
  readonly result: AnalysisResult<O>;
  /** What the run left, for the session and for `why`. ABSENT when a pre-run honesty gate short-circuited (R14). */
  readonly trace?: RunTrace;
  /** The whole record of the run, for the one who runs the module by hand. No part of the library reads it. */
  readonly snapshot?: RuntimeSnapshot;
  /** Present only for a kind:'test' run that produced an output (never for degenerate/transform). */
  readonly hypothesis?: HypothesisRecord;
}

export interface AnalysisModule<I = unknown, O extends AnalysisOutput = AnalysisOutput> {
  readonly id: string;
  readonly kind: AnalysisKind;
  readonly def: AnalysisDef<I, O>;
  run(input: I, opts?: RunAnalysisOptions): Promise<AnalysisRunResult<O>>;
}
