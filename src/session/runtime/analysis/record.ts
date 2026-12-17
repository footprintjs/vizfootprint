import type { FdrStep } from '../../../fdr/index.js';
import type { RuntimeSnapshot } from 'footprintjs';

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
  /** The footprintjs run this analysis executed (the kernel tier), if it ran. */
  readonly snapshot?: RuntimeSnapshot;
  /** The kernel state key the target's value lives under (column name / resolved scalar key). */
  readonly kernelKey?: string;
  /** The cross-tier join key stamped on the landed commit. */
  readonly correlationId?: string;
  /** kind:'test' — the online-FDR ledger row. */
  readonly fdrStep?: FdrStep;
}

/** No column landed — the shared empty slot map an analysis that wrote nothing carries. */
export const EMPTY_SLOTS: ReadonlyMap<string, string> = new Map();
