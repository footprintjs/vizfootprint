import type { NotJudgedView } from './selections.js';

/** One online-FDR ledger row. */
export interface LedgerStep {
  readonly step: number;
  readonly hypothesisId: string;
  readonly pValue: number;
  readonly alphaThreshold: number;
  readonly reject: boolean;
  readonly wealthAfter: number;
}

/** The two-truths FDR ledger: cursor-local vs global, with the honesty line. */
export interface LedgerView {
  readonly procedure: string;
  readonly alpha: number;
  /** GLOBAL test count (all branches, monotone, never refunded). */
  readonly tests: number;
  readonly discoveries: number;
  readonly wealth: number;
  readonly steps: readonly LedgerStep[];
  /** CURSOR-LOCAL truth: tests visible on this branch at the cursor. */
  readonly cursorTests: number;
  /** The verbatim honesty line rendered under the two truths. */
  readonly honesty: string;
}

/** An unmet request, filed with a taxonomy code (never dropped). */
export interface GapView {
  readonly code: string;
  readonly op: string;
  readonly detail: string;
  readonly target?: string;
}

/** A declared analysis's readiness at the current cursor. */
export interface ReadinessView {
  readonly id: string;
  readonly kind: string;
  readonly produces: string;
  readonly ready: boolean;
  readonly blockedBy?: string;
  readonly missingColumns?: readonly string[];
  readonly selectedRows?: number;
  readonly minPoints?: number;
  /** The `minPoints` guard could not be judged here, so the analysis is not ready: the session's reason (`AnalysisReadiness.guardNotJudged`), or `unstated` for a reason the wire gave that this build does not know. Absent otherwise. */
  readonly guardNotJudged?: NotJudgedView['reason'] | 'count-refused' | 'unstated';
}
