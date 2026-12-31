import type { Actor, Cause } from '../../cause/index.js';
import type { AgentCallIdentity, CommitRecord } from '../../log/index.js';
import type { AnalysisKind, AnalysisOutput, AnalysisResult } from '../../analysis/index.js';
import type { FdrStep, HypothesisRecord } from '../../fdr/index.js';
import type { DataReason } from '../positionRows.js';
import type { RowPlacement } from '../rowPlacement.js';
import type { GapCode, GapRow } from './gaps.js';

/** The invocation was refused before execution; it makes no claim about rows. */
export interface GuardRefusalResult {
  readonly ok: false;
  readonly reason: 'guard-failed';
  readonly detail: string;
}

/** Fields shared by executed analyses and pre-execution invocation refusals. */
interface AnalysisCommitFields {
  readonly analysisId: string;
  /** The cause-tagged L1 record landed for this invocation. Absent when nothing landed: a degenerate run, and a refusal, which `gap` names. */
  readonly commit?: CommitRecord;
  /** kind:'test' only — the emitted HypothesisRecord (absent for transforms / degenerate). */
  readonly hypothesis?: HypothesisRecord;
  /** kind:'test' + non-degenerate — the online-FDR stepper's decision for this test. */
  readonly fdrStep?: FdrStep;
  /** Columns landed back into the data space (columns-channel transforms; R11). */
  readonly materialized?: readonly string[];
  /**
   * How the values met the rows they landed on, when the act ran over one table
   * and its columns land on ANOTHER: placed by row key, never by position — the
   * two tables, their keys, and how many rows got a value, got none, or were not
   * written ({@link RowPlacement}). Absent when it landed on the table it read.
   */
  readonly placement?: RowPlacement;
  /**
   * What did not land and why, filed as a gap (R14) instead of silently dropped. Beside a
   * `commit`, the act happened and this is the part of it that did not land. Without one,
   * this is why the act was refused: an act that can leave nothing behind leaves no step.
   */
  readonly gap?: GapRow;
}

/** Unknown kind is possible only for a refused, undeclared invocation. */
export type AnalysisCommit = AnalysisCommitFields & (
  | { readonly kind: AnalysisKind; readonly result: AnalysisResult<AnalysisOutput> }
  | { readonly kind: AnalysisKind | 'unknown'; readonly result: GuardRefusalResult }
);

/** An analysis's readiness (D12 guards+skills framing): can it run at the current cursor? */
export interface AnalysisReadiness {
  readonly id: string;
  readonly kind: AnalysisKind;
  readonly produces: AnalysisOutput['as'];
  /**
   * The columns are there, and the selection has at least `minPoints` rows. It counts the rows and does not read their cells: a `regression`
   * over a column with many empty cells can be ready, and still answer `degenerate-fit` with the number of points it found.
   */
  readonly ready: boolean;
  /** The taxonomy code that blocks it, if not ready. */
  readonly blockedBy?: GapCode;
  /** Input columns not (yet) present in the table. */
  readonly missingColumns?: readonly string[];
  /** The honesty floor, if declared. */
  readonly minPoints?: number;
  /** Rows under the current selection (the analysis input size). */
  readonly selectedRows?: number;
  /**
   * Present when the `minPoints` guard could not be judged here, because the
   * selected count could not be read: `data-replaced` / `version-unknown` / `version-incomparable` (the
   * default table's rows here are not the rows this position's commit saw,
   * `TimeState.notJudged`) or `count-refused` (the engine could not count).
   * The analysis is then not `ready`, and `blockedBy` is absent: nothing
   * failed the guard, nothing passed it.
   */
  readonly guardNotJudged?: DataReason | 'count-refused';
}

export interface FdrSummary {
  readonly procedure: 'LORD++' | 'alpha-investing';
  readonly alpha: number;
  readonly tests: number;
  readonly discoveries: number;
  readonly wealth: number;
  readonly ledger: readonly FdrStep[];
}

/**
 * Who declared the analysis now in force under an id. `definition`: the
 * dashboard's own definition declares it, and nothing session-local covers it.
 * `host`: the host called the session's own `registerAnalysis` for it, outside
 * any act — no commit stands behind it. After a replay both can be those of the
 * dashboard that the log was made with. `act`: the first `analyze` commit that
 * has the declaration, and the actor who brought it (that commit's
 * `declaredBy`, else its `cause.requestedBy`) — read from the record, so it
 * answers the same after a replay from a log. `unlanded`: an act that is not an agent's brought it and
 * its commit has not landed — the act is still running (`ended: false`), or it
 * ended without landing (`ended: true`: refused or failed). Such an act's
 * declaration is in force from the moment the act begins and stays in force
 * however it ends, as it always has; no commit stands behind it, so a replay
 * of the log does not bring it back. An agent's declaration takes force only
 * once its act's commit lands, so it is always `act`.
 */
export type AnalysisDeclarer =
  | { readonly by: 'definition' }
  | { readonly by: 'host' }
  | { readonly by: 'act'; readonly commitId: string; readonly actor: Actor }
  | { readonly by: 'unlanded'; readonly actor: Actor; readonly ended: boolean };

/** Options for a direct `declareAnalysis` invocation. The act goes by them as they are at the call, so the same object and cause can serve the next one. Rows and code of your own are another matter: see `input` and `def`. */
export interface DeclareAnalysisOptions {
  /** Host-runtime execution identity, separate from the batch correlation. */
  readonly agentCall?: AgentCallIdentity;
  /** Register (and validate) a def/module under `id` before running it (SPEC §7 `declareAnalysis(id, def)`). One written in code stays yours, and its functions are taken when it runs. Leave it as it is until the act has landed. */
  readonly def?: import('../../def/types.js').AnalysisSlot;
  /** Explicit input rows. Absent = the current selection (or the FULL table for a columns-channel analysis). They stay yours, and an analysis written in code gets this very list and its rows. Leave them as they are until the act has landed. No log carries them, so the commit says what a replay has to know of them (`AnalysisAct.rows`). Where the table gives neither these rows nor the same answer, a replay does not make the act again (`ReplayResult.notMade`). */
  readonly input?: readonly Record<string, unknown>[];
  /** Which table to read input from / materialize into. Default: the session default table. */
  readonly table?: string;
  /** The two-slot cause. `computedBy` is ALWAYS forced to 'system' (R1). */
  readonly cause?: Cause;
  /** Acting principal (sets `requestedBy`). Default: the session default. */
  readonly as?: Actor;
  /** Turn/gesture grouping label; exact call evidence is separate agentCall metadata. */
  readonly correlationId?: string;
}
