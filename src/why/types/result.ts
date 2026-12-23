import type { WhyTarget, CrossTierMiss, DroppedRef, WhyFlags, RelatedCommit } from './requests.js';
import type { TierCommit } from './records.js';

/**
 * WHAT THE KERNEL SLICE COULD NOT ESTABLISH. `commitIds` is the chain the
 * record can prove; this says where the proof stops. Every field repeats what
 * the record reader (foottrace) reported about its own slice — nothing here is
 * inferred by this library, and nothing the reader reported is left out.
 *
 * An answer with any limit is still an answer. It is not a complete one:
 * {@link WhyFlags.kernelLimitsReported} is `true`, and a consumer that shows
 * the chain must show that too. The reverse does not hold: no reported limit
 * is not proof of a complete chain (see the flag).
 */
export interface KernelSliceLimits {
  /** A budget cut the slice: commits upstream of the cut are missing from `commitIds`. `null` = not cut. */
  readonly truncated: { readonly byDepth: boolean; readonly byNodes: boolean } | null;
  /** How the reads behind the chain's edges were known — the reader's own word (`'execution-tree'`, …). */
  readonly readsKind: string;
  /** Steps the reader saw, and how many had a recorded read. `null` = it reported no coverage. Zero steps with reads = reads were not recorded: dependencies are then unknowable, not absent. */
  readonly readsCoverage: { readonly steps: number; readonly stepsWithReads: number } | null;
  /** Commits that took input the run did not track (`'args'`, `'env'`, `'silent'`): what flowed in through it is not in the chain. */
  readonly untracked: readonly { readonly commitId: string; readonly sources: readonly string[] }[];
  /**
   * Commits that read, or built on, a key that no commit in the chain wrote. Its value came from BEFORE the run,
   * or it had none: `absentReads` names the key too where the reader can tell.
   */
  readonly preRun: readonly { readonly commitId: string; readonly keys: readonly string[] }[];
  /** How many of the chain's edges are not certain: a possible source, or one resting on nested rows where the reader of a key may not have read the part that changed. */
  readonly uncertainEdges: number;
  /**
   * Reads that found nothing, keyed by their native commit: the step's LAST read of each key returned no value, so
   * what the step used instead is not in the chain. Absent when none was reported; a reader before Foottrace 4.3.0
   * reports none.
   */
  readonly absentReads?: readonly {
    readonly commitId: string;
    readonly keys: readonly string[];
    /**
     * The same name at a longer path, which held a value the step did not read, and the step that last wrote it.
     * `path` is the reader's own text: its parts are joined by U+001F, and `pathSegments` of `foottrace/paths` splits it.
     */
    readonly elsewhere?: readonly { readonly key: string; readonly path: string; readonly writer: string }[];
    /** Keys that may be at such a path, or at more of them, where the reader did not look. */
    readonly moreElsewhere?: readonly string[];
  }[];
  /** Outside inputs the reader actually observed, keyed by their native commit. Absent when none was reported. */
  readonly outsideInputs?: readonly {
    readonly commitId: string;
    readonly declared?: readonly string[];
    /** Presence means a native call started, even when it named no targets. */
    readonly call?: { readonly targets: readonly string[]; readonly incomplete?: true };
  }[];
  /** The reader could not admit outside-input evidence; this does not invalidate the value record. */
  readonly outsideInputGaps?: readonly {
    readonly commitId: string;
    readonly reason: 'invalid-data' | 'node-limit';
  }[];
  /** The reader's own statements about the slice, verbatim. */
  readonly notes: readonly { readonly code: string; readonly detail: string }[];
}

/**
 * The composed answer — the MINIMAL commit set the target depends on, as flat
 * `{tier, id, kind}` records plus per-tier honest misses. No prose fields (A2).
 */
export interface CrossTierSlice {
  readonly ok: true;
  readonly targetKind: WhyTarget['kind'];
  /** The anchor key the kernel slice roots at (column name / resolved scalar key). */
  readonly key: string;
  /** Optional turn/batch label, whether or not exact call attribution succeeds. */
  readonly correlationId?: string;
  /** Did the persisted native call identity uniquely match an agent frame? */
  readonly threaded: boolean;
  /** The viz anchor, under the existing viz id/correlation lookup policy. */
  readonly viz: { readonly commitId: string };
  /** The agent tool-call frame, or `null` when the agent tier is an honest miss. */
  readonly agent: { readonly toolCallId: string; readonly runtimeStageId: string; readonly runId: string } | null;
  /** The R9 kernel minimal set, or `null` when the kernel tier is an honest miss. */
  readonly kernel: {
    readonly writerId: string;
    readonly commitIds: readonly string[];
    readonly stageIds: readonly string[];
    /** `snapshot.runId` — `null` only for a pre-9.11.0 snapshot (see {@link WhyFlags.kernelRunIdAvailable}). */
    readonly runId: string | null;
    /** What the record could NOT establish about `commitIds` (see {@link KernelSliceLimits}). Always present. */
    readonly limits: KernelSliceLimits;
  } | null;
  /** The flat, tier-tagged union of every commit in the composed set. */
  readonly commits: readonly TierCommit[];
  /** Every tier that could not be threaded, typed (A4). */
  readonly misses: readonly CrossTierMiss[];
  /**
   * Commits the target named that this answer could not honour — absent when
   * none was (so an answer with nothing to disclose costs nothing to say so).
   * Dropping them is the law and stays; being SILENT about them was the defect.
   *
   * **What a surface owes this field.** A disclosure that reaches the wire and
   * no reader is not a disclosure, so a surface that shows a `why` answer says
   * what was named — quietly, once — and it keeps the two {@link DroppedRef}
   * reasons APART, because they send a reader to different places: *on another
   * branch* means the log really holds that commit and these words stand at a
   * moment that never saw it; *unverified* means the answer could not find it
   * at all. It offers no repair and links no commit — this answer declined to
   * vouch for that citation, and a link would hand it back.
   *
   * The words themselves stay out of here: this composed answer is
   * machine-shaped and carries no prose (A2), so each surface writes its own.
   */
  readonly dropped?: readonly DroppedRef[];
  readonly flags: WhyFlags;
  /** kind:'hypothesis' only — the online-FDR ledger row for the test (machine context). */
  readonly fdr?: { readonly step: number; readonly reject: boolean };
}

/**
 * No provenance to walk. `no-such-target`: the target could not be located in
 * the session (an unknown column / analysis / slot / view). `declared-in-def`:
 * the target EXISTS — a view's words, or its picture, are the declaration's
 * own — but no commit landed them. `nothing-live`: the view is here and holds
 * NOTHING at this cursor, so there is no selection to be the reason for; it is
 * kept apart from `declared-in-def` because a selection has no declaration to
 * fall back to, and apart from `no-such-target` because the view is real — a
 * reader who cleared a brush should be told the brush is gone, not that the
 * view does not exist. A consumer must not read `ok: false` as "unknown
 * target" without looking at `missing`.
 */
export interface WhyTargetMiss {
  readonly ok: false;
  readonly missing: 'no-such-target' | 'declared-in-def' | 'nothing-live';
  readonly target: WhyTarget;
  /**
   * A MISS NAMES WHAT REACHED THE TARGET, so a reader is told everything the
   * door knows, not only that nothing shaped it — omit, never deny, applied to
   * the miss. Every commit that reached the target and did NOT shape it, each
   * in the role it was named in ({@link RelatedCommit} — the one shape `why()`
   * already uses for a related commit, never a twin): a `reaching-clause` that
   * was `narrowed` (it reached the chart and said nothing about its rows, so it
   * rides with its `narrowed: { column, reason }`), or a `derived-column` act
   * that computed a column the chart draws (it made a column, it did not shape
   * the picture). In branch order, root → cursor, one row per commit — the same
   * admission `why()` gives a related commit: validated against this branch,
   * so an id off it is dropped, never admitted.
   *
   * ABSENT (no key, never `undefined`) when nothing reached, so a chart nothing
   * reached answers byte-identically to the answer given before this field
   * existed. `missing` stays `declared-in-def`: the picture IS the definition's
   * — and now the reader also sees the silent clause and the act that computed
   * a column the chart does not draw with.
   *
   * Only the `chart` kind's miss carries it. A `selection` miss (`nothing-live`)
   * and a `prose` miss have nothing that "reached" them in this sense — a
   * cleared brush was reached by no clause, and words are landed, not reached.
   */
  readonly reached?: readonly RelatedCommit[];
  /**
   * On a `no-such-target` miss of a view-shaped target (`selection`, `chart`, `prose`) whose
   * `viewId` no view or layer answers to: the closest addresses the overview lists, closest
   * first, at most 5, each with its declared label — the same answer a `needs-view` refusal
   * carries (`RefusalGap.nearest`). Absent when nothing is close, and on every other miss.
   */
  readonly nearest?: readonly { readonly viewId: string; readonly label?: string }[];
}

export type WhyResult = CrossTierSlice | WhyTargetMiss;
