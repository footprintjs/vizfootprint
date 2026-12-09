import type { AnalysisCommit } from 'vizfootprint/session';

type Failed = Extract<AnalysisCommit['result'], { ok: false }>;

/** A refusal before execution is not a data fit or an engine read failure; a degenerate result is said by the caller, who knows the analysis (its `missing` says whether the fit or only its p-value is absent). */
export function analysisOutcomeText(result: Failed, degenerate: (result: Extract<Failed, { reason: 'degenerate-fit' }>) => string): string {
  if (result.reason === 'degenerate-fit') return degenerate(result);
  if (result.reason === 'guard-failed') return `not run — ${result.detail}`;
  return `unavailable — the engine refused the read: ${result.rejection.detail ?? result.rejection.reason}`;
}
