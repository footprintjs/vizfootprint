import type { CommitRecord } from '../../log/index.js';
import type { CommitResponse, ClauseTravel, AgentEventFrame } from './records.js';
import type { RuntimeSnapshot } from 'footprintjs';
import type { FdrStep } from '../../fdr/index.js';
import type { RelatedCommit } from './requests.js';

/**
 * The resolved provenance a caller (the session) hands `why()` — every input the
 * three tier-resolvers need, gathered DURING the run (never post-processed).
 */
export interface WhySources {
  /** The full viz commit log — for correlationId-FIELD resolution + commit validation. */
  readonly vizRecords: readonly CommitRecord[];
  /** The viz commit that declared the target (the analysis's landed commit / kernel's originating brush). */
  readonly declaringCommitId: string;
  /**
   * The QUALIFIER for the anchor row, when the anchor is itself a reaching
   * clause (a chart whose newest shaping act is another view's brush).
   *
   * WHY it exists: `why()` reports one row per commit and the first role wins,
   * so a commit that is BOTH the anchor and a reaching clause is reported once
   * — as `declaring`. Without this field its `response` would be dropped
   * precisely where a reader needs it most (the act you just made is usually
   * the newest one), and an answer must not gain or lose the meaning with the
   * data. Absent for every other target, so every pre-existing answer is
   * byte-identical.
   */
  readonly declaringResponse?: CommitResponse;
  /** {@link declaringResponse}'s twin for a travelled clause: the anchor's `via`, so the one row a travelled anchor gets does not lose HOW it reached the chart. Absent for every other target. */
  readonly declaringVia?: ClauseTravel;
  /** `'given'` when the app handed in the rows of the declaring act and they are not known to be the table's own. Absent for every other target. */
  readonly declaringRows?: 'given';
  /** Viz select/filter commits that formed the analysis input (empty for a full-table transform). */
  readonly inputSelectionCommitIds: readonly string[];
  /** The footprintjs run that computed the target (the kernel tier). Absent → `no-kernel-snapshot`. */
  readonly kernelSnapshot?: RuntimeSnapshot;
  /** The kernel state key the target's value lives under. Absent → `kernel-key-unresolved`. */
  readonly kernelKey?: string;
  /** Turn/batch label for viz grouping; cannot prove an agent call. */
  readonly correlationId?: string;
  /** Caller-supplied agent event frames (sanctioned EventMeta shape). Absent → `no-agent-tier`. */
  readonly agentEventLog?: readonly AgentEventFrame[];
  /** kind:'hypothesis' — the target's online-FDR ledger row (machine context, not a commit). */
  readonly fdrStep?: FdrStep;
  /**
   * The commits the TARGET ITSELF points at — a view's words at the proposal
   * they were accepted from, a selection at the act that put it there, a chart
   * at everything that shaped it — each validated against the log before it
   * enters the set. A `reaching-clause` may carry its `response` qualifier and,
   * when it filtered nothing, its `narrowed` marker.
   */
  readonly relatedCommits?: readonly RelatedCommit[];
  /**
   * The commit ids this log holds that are NOT in {@link vizRecords} — every
   * other branch. Supplied ONLY so a dropped citation can say *"it is on
   * another branch"* rather than the untrue *"the log does not hold it"*; not
   * one of these may ever enter the commit set. It is the same courtesy
   * `proseWorld` pays at the describe door (`src/session/README.md`, law 5).
   * Absent, a drop is honestly reported as `unverified` — all a caller that
   * offered only the branch has said.
   */
  readonly commitsElsewhere?: readonly string[];
}
