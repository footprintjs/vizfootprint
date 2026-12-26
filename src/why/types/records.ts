import type { LINK_RESPONSES, ReachRelation } from '../../links/index.js';
import type { RuntimeSnapshot } from 'footprintjs';

/** The three provenance tiers a value can depend on. */
export type Tier = 'viz' | 'agent' | 'kernel';

/**
 * The ROLE a commit plays in a target's provenance (machine tag, never prose),
 * documented in the order a reader walks them: the anchor, its inputs, the two
 * other tiers, then the roles each target kind adds.
 */
export type TierCommitKind =
  | 'declaring' // the viz commit that declared/produced the target
  | 'input-selection' // a viz select/filter that formed the analysis input — and, for a chart, the view's OWN live clause (it draws its own brush)
  | 'kernel-stage' // a footprintjs stage the target's value flows through
  | 'agent-frame' // the agent tool-call that dispatched the run
  | 'proposal' // prose: the proposing commit the words were accepted from
  | 'basis' // prose: the commit the words state they were written at
  | 'ref' // prose: a commit the words cite by a span
  | 'reaching-clause' // chart: a selection on ANOTHER view that reaches this one through the link graph — the {@link TierCommit.response} says what it does here, and {@link TierCommit.narrowed} says when it did NOTHING here
  | 'binding' // chart: a `reencode` that changed which column one of this view's channels draws
  | 'arrangement' // chart: a layout note on this view's own scope (a sheet's sort, a preset)
  | 'link-edit' // chart: an edit of a link edge INTO this view (its response, mapping or onClear)
  | 'derived-column' // chart: the act that COMPUTED a column this view's encoding draws — so "why does it look like this" reaches the arithmetic
  | 'origin' // selection: the commit an undo reverted to put this selection back (`cause.revertOf`)
  | 'replaced' // selection: the clear that made room for this selection when a saved picture was applied (`cause.replacedBy`)
  | 'sibling'; // selection: another commit of the same batch — one `correlationId`, e.g. one `applySaved` landing several conditions

/**
 * The responses a reaching selection can carry into a consumer — today
 * `filter | highlight | navigate | mirror`. WHY a FIELD and not four kinds: a
 * clause reaching a chart plays ONE role (`reaching-clause`) with four
 * meanings — filtering its rows is not the same act as lighting them up — and
 * a role that needs a qualifier takes a qualifier.
 *
 * Derived from `LINK_RESPONSES` rather than spelled again: `none` is excluded
 * by construction (an edge carrying it does not reach a consumer at all, and
 * nor does an encoding edge's `follow`, which is not a selection response), and
 * a fifth link response widens this type the day it is added instead of being
 * quietly cast into a value the type says is impossible.
 */
export type CommitResponse = Exclude<(typeof LINK_RESPONSES)[number], 'none'>;

/** One commit in the composed cross-tier set. Pure ids + tier/role tags. */
export interface TierCommit {
  readonly tier: Tier;
  /** The tier-native id (viz commit id / agent toolCallId / kernel runtimeStageId). */
  readonly id: string;
  /** Stable, index-free stage id for kernel commits (assertable). Absent off-kernel. */
  readonly stageId?: string;
  /** The role this commit plays. */
  readonly kind: TierCommitKind;
  /** The qualifier a `reaching-clause` needs — what the receiving view DOES with the selection. Absent on every other role. */
  readonly response?: CommitResponse;
  /**
   * Present exactly when this `reaching-clause` reached the view and the
   * DEFINITION says the table it reads has no such column: the column, and the
   * sentence saying so (`../session/clausesReaching.ts` · `unjudgeableWords`,
   * the one owner — the same words a read door reports on
   * `ReachingClause.narrowed`).
   *
   * Such a clause filtered NOTHING, so it is never the ANCHOR of a chart's
   * answer — "the commit that shaped what you see" would be a false credit.
   * It is still listed, because a clause nobody mentions reads as a clause
   * nobody sent: **omit, never deny**. Absent = it was judged, or the
   * definition does not declare the table's columns and therefore says nothing
   * either way (`columnStanding` · `undeclared`).
   */
  readonly narrowed?: {
    readonly column: string;
    readonly reason: string;
  };
  /**
   * Present exactly when this `reaching-clause` TRAVELLED a declared relation
   * to reach the view (`../session/types.ts` · `ClauseVia`): the relation
   * (`path`), its declared label when it has one, how many source rows the
   * clause matched (`rows`) and how many far-column values it became
   * (`values`) — "the pick on the scatter reached the years through
   * planets.radius_ref → references.ref: 3 planets → 7 references". Such a
   * clause was JUDGED on the far column, so it may anchor the answer like any
   * other; `narrowed` and `via` never ride one row together. Absent = the
   * clause arrived as its source made it.
   */
  readonly via?: ClauseTravel;
  /**
   * `'given'` on the `declaring` row of an act whose rows the app handed in, where they are not known to be the
   * table's own (`AnalysisAct.rows`). No pick is named for such rows, because nobody can say what chose them.
   * Absent = the act read the table, or rows of the table that the app handed in, or the table gives the same answer.
   */
  readonly rows?: 'given';
}

/** {@link TierCommit.via}'s shape, named once for the three rows that carry it (`TierCommit`, `RelatedCommit`). */
export interface ClauseTravel {
  readonly path: readonly ReachRelation[];
  readonly label?: string;
  readonly rows: number;
  readonly values: number;
}

/**
 * The SANCTIONED agent-tier record shape (C4) — the subset of the host agent's
 * `EventMeta` a caller-supplied event log carries, plus payload.toolCallId.
 * Exact identity is `(runId, toolCallId)`: call ids can repeat across runs,
 * and several calls in a batch can share runtimeStageId. Correlation is only
 * a turn label, never proof of a particular call. No address is read from
 * model arguments or invented by the resolver.
 */
export interface AgentEventFrame {
  /** Call id within the native run (the pair is the join anchor). */
  readonly toolCallId: string;
  /** The run this frame belongs to — disambiguates the colliding `runtimeStageId`. */
  readonly runId: string;
  /** footprintjs runtimeStageId of the tool-call stage. Collides across runs (see above). */
  readonly runtimeStageId: string;
  /**
   * The turn/batch label, from `EventMeta.correlationId` (the host agent
   * ≥ 9524460). ABSENT when the installed runtime doesn't populate it — the
   * caller's harvester passes it through verbatim, never fabricates it.
   */
  readonly correlationId?: string;
}

/**
 * A turn envelope carrying cross-tier addresses (adjudication
 * C1: promoted from the spike's `JoinRecord`). Every field is OPTIONAL because a
 * a real session may thread only some tiers; the label alone never proves a
 * particular agent call. An unthreaded tier is an honest
 * {@link CrossTierMiss}, never a fabricated address.
 */
export interface CorrelationEnvelope {
  readonly correlationId: string;
  readonly viz?: { readonly commitId: string };
  readonly agent?: AgentEventFrame;
  readonly kernel?: { readonly snapshot: RuntimeSnapshot; readonly key: string };
}
