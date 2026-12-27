import type { FdrStep } from '../../../fdr/index.js';
import type { RunTrace } from '../../../why/types.js';

/**
 * Per-invocation provenance the session captures DURING a `declareAnalysis` (the
 * L6 `why()` inputs — gathered live, never post-processed). One record per
 * analysis result that landed a commit.
 */
export interface WhyProvenance {
  readonly analysisId: string;
  /** The viz commit `declareAnalysis` landed for this invocation. */
  readonly declaringCommitId: string;
  /** The select/filter commits that formed the analysis input (empty for a full-table transform). */
  readonly inputSelectionCommitIds: readonly string[];
  /** What the run of this analysis left (the kernel tier), if it ran. */
  readonly trace?: RunTrace;
  /** The key in it that the target's value stands under (a column's name, or where the run proves its one number). */
  readonly kernelKey?: string;
  /** The cross-tier join key stamped on the landed commit. */
  readonly correlationId?: string;
  /** kind:'test' — the online-FDR ledger row. */
  readonly fdrStep?: FdrStep;
}

/** No column landed — the shared empty slot map an analysis that wrote nothing carries. */
export const EMPTY_SLOTS: ReadonlyMap<string, string> = new Map();
