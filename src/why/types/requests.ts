import type { ProseSlot } from '../../prose/types.js';
import type { TierCommitKind, CommitResponse, ClauseTravel, Tier, AgentEventFrame } from './records.js';

/**
 * The five target kinds one `why()` answers. `column` = a materialised column;
 * `hypothesis` = a scalar/ledger row (C2); `prose` = a view's words;
 * `selection` and `chart` = what a view HOLDS and what a view SHOWS.
 *
 * R1: the two view-shaped targets ride the SAME join — nothing here is a second
 * algorithm. What differs is how the session builds {@link WhySources} for them:
 * each kind has its own ANCHOR law, stated at the target and in
 * `src/why/README.md`.
 */
export type WhyTarget =
  | { readonly kind: 'column'; readonly column: string }
  | { readonly kind: 'hypothesis'; readonly analysisId: string }
  /** A view's words: the `describe` commit that landed them, the selections they were written under, the proposal they were accepted from, the commits they cite, and the analysis they quote. */
  | { readonly kind: 'prose'; readonly viewId: string; readonly slot: ProseSlot }
  /**
   * What a view HOLDS: its live selection. The anchor is the commit that LANDED
   * it (R2); the other views' clauses live at that moment are the input (the
   * neighbourhood a walk was taken under); `origin` / `replaced` / `sibling`
   * name the act that put it there. No live clause at this cursor → an honest
   * `nothing-live` — a cleared selection is not a selection.
   */
  | { readonly kind: 'selection'; readonly viewId: string }
  /**
   * What a view SHOWS: its picture. The anchor is the LAST commit on the branch
   * that shaped it (R3) — a reaching clause, a binding, an arrangement, a link
   * edit, or its own live clause — and every one of those rides as a related
   * commit, together with the act that computed each derived column the
   * encoding draws. Nothing shaped it → `declared-in-def`: the chart looks the
   * way the definition says.
   */
  | { readonly kind: 'chart'; readonly viewId: string };

/** Documented registry gaps the answer surfaces honestly (never faked). */
export interface WhyFlags {
  /**
   * `snapshot.runId` availability (footprintjs fba2886, shipped 9.11.0 —
   * C4 CLOSED). `true` on any snapshot from an installed fp ≥9.11.0.
   * `false` only for a snapshot from an older/duck-typed kernel predating the
   * field — kernel commits then fall back to `runtimeStageId` ONLY, scoped to
   * this snapshot; a runId qualifier is needed to disambiguate the same stage
   * across independent kernel runs (their `runtimeStageId` strings collide by
   * design — execution indices reset per run).
   */
  readonly kernelRunIdAvailable: boolean;
  /**
   * `true` when the record reader reported at least one thing it could not
   * establish about the kernel chain ({@link KernelSliceLimits}): a cut slice,
   * no recorded reads, an untracked input, a value from before the run, a read
   * that found nothing, an uncertain edge, any note.
   *
   * `false` means the reader reported NONE — not that the chain is complete.
   * The reader cannot see a value that came through a closure, a module
   * constant or an outside call, and reports nothing for one. It is also
   * `false` when there is no kernel slice at all; that case is in `misses`.
   */
  readonly kernelLimitsReported: boolean;
}

/**
 * One commit the target NAMED that this answer could not honour, so the reader
 * learns it was named. The law it discloses (`src/session/README.md`, law 5)
 * is *refuse what the author can fix, disclose what they cannot*: an authored
 * `refs[]` citation to another branch is REFUSED at the describe door, where
 * the writer can seek and repair it — but `basis.atCommit` is inert data that
 * door does not judge, so an off-branch one lands, and a log restored from the
 * wire can carry either. Those are dropped from the commit set (never faked as
 * provenance) and named here instead of vanishing.
 */
export interface DroppedRef {
  /** The commit id the target named. */
  readonly id: string;
  /** The role it was named in — the same tag it would have carried in `commits`. */
  readonly kind: TierCommitKind;
  /**
   * Why it could not be honoured. `off-branch`: the log holds this commit, but
   * on another branch — the words stand at a moment that never saw it, so the
   * fix is to seek there (or bring the step over) and write them again.
   * `unverified`: this answer could not find the commit at all — a ghost id, or
   * a caller that supplied only the branch and not the rest of the log.
   */
  readonly reason: 'off-branch' | 'unverified';
}

/**
 * The roles a RELATED commit may be named in: every kind EXCEPT the four
 * `why()` assigns itself — `declaring` (it resolves the anchor),
 * `input-selection` (it reads that list), and the two off-viz tiers.
 */
export type RelatedCommitKind = Exclude<TierCommitKind, 'declaring' | 'input-selection' | 'kernel-stage' | 'agent-frame'>;

/** One commit the target names, with the role it is named in and (for a reaching clause) its qualifiers. */
export interface RelatedCommit {
  readonly id: string;
  readonly kind: RelatedCommitKind;
  readonly response?: CommitResponse;
  /** {@link TierCommit.narrowed} — carried through to the row unchanged, so a caller marks a clause once and `why()` never re-judges it. */
  readonly narrowed?: {
    readonly column: string;
    readonly reason: string;
  };
  /** {@link TierCommit.via} — carried through unchanged, for the same reason: the session travelled the clause once, and `why()` only reports it. */
  readonly via?: ClauseTravel;
}

/** Per-tier honest miss — an unthreaded/unresolvable tier, typed, never dropped. */
export interface CrossTierMiss {
  readonly tier: Tier;
  readonly missing:
    | 'no-viz-commit' // no commit carries the join key / declaring id
    | 'no-join-key' // no exact host-runtime call identity recorded
    | 'no-agent-tier' // no agent event log supplied
    | 'no-agent-frame' // event log supplied but no frame matches the key
    | 'ambiguous-join' // several frames carry the exact identity; none is guessed
    | 'no-kernel-snapshot' // no footprintjs run recorded for the target
    | 'kernel-key-unresolved'; // the anchor key produced no slice
  /** Every exact candidate, disclosed only for an ambiguous agent join. */
  readonly candidates?: readonly AgentEventFrame[];
}
