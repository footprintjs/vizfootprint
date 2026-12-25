/**
 * L6 — the three TIER-RESOLVERS. Each is a pure function over ONE tier's inputs;
 * `why()` (in `./why.ts`) composes them. None of them post-processes a trace —
 * they read structure gathered during the run.
 *
 * Record readers come from foottrace's public root:
 *   - `sliceForKey(commitLog, key, keysRead, opts?)` → `VariableSlice`
 *   - `keysReadFromExecutionTree(tree)` → `KeysReadSource`
 *   - `sliceToJSON(slice)` → `SliceJSON` ({ writerId?, nodes?, missing?, … })
 *   C4/HONEST-GAP CLOSED: `RuntimeSnapshot.runId: string`
 *     (`.../runner/ExecutionRuntime.d.ts:39`, shipped footprintjs 9.11.0,
 *     source fba2886) — `getSnapshot()` now stamps the run's id on every
 *     snapshot, disambiguating kernel commits across independent runs of the
 *     same chart (their `runtimeStageId` strings still collide by design —
 *     execution indices reset per run). Read defensively below anyway: a
 *     snapshot handed in by an older/duck-typed kernel may still omit it, and
 *     that stays an honest `runId: null` / `kernelRunIdAvailable: false`
 *     fallback, never a crash.
 */

import { engine } from '../analysis/engine/index.js';
import type { AgentCallIdentity, CommitRecord } from '../log/index.js';
import type { AgentEventFrame, CrossTierMiss, KernelSliceLimits, RuntimeSnapshot } from './types.js';

/** A resolver either returns its tier's payload or a typed {@link CrossTierMiss}. */
type Resolved<T> = T | { readonly miss: CrossTierMiss };

/** `true` when a resolver returned a miss (type-narrowing helper). */
export function isMiss<T>(r: Resolved<T>): r is { readonly miss: CrossTierMiss } {
  return typeof r === 'object' && r !== null && 'miss' in r;
}

/**
 * VIZ tier — resolve the declaring commit. When a `correlationId` is present, it
 * is resolved by the FIRST-CLASS `CommitRecord.correlationId` field (D20 — never
 * the id-overload the pre-e6470ec spike used); the resolved id must be a real
 * log entry. Falls back to the declaring id when the target wasn't threaded.
 */
export function resolveVizTier(
  correlationId: string | undefined,
  declaringCommitId: string,
  records: readonly CommitRecord[],
): Resolved<{ readonly commitId: string }> {
  if (correlationId !== undefined) {
    // Address by the join-key FIELD, not the commit id. When the declaring
    // commit itself carries the key (the session case), prefer it so the anchor
    // is deterministic even if some other commit reused the same key; otherwise
    // fall back to the sole field-carrier (the x3 brush case).
    const declaring = records.find((r) => r.id === declaringCommitId);
    if (declaring?.correlationId === correlationId) return { commitId: declaring.id };
    const byField = records.find((r) => r.correlationId === correlationId);
    if (!byField) return { miss: { tier: 'viz', missing: 'no-viz-commit' } };
    return { commitId: byField.id };
  }
  const byId = records.find((r) => r.id === declaringCommitId);
  if (!byId) return { miss: { tier: 'viz', missing: 'no-viz-commit' } };
  return { commitId: byId.id };
}

/**
 * AGENT tier — resolve the tool-call frame from a CALLER-SUPPLIED event log by
 * exact host-runtime call identity. Turn correlation never proves a call.
 * the host agent is never
 * imported here; the resolver consumes the typed {@link AgentEventFrame} shape.
 */
export function resolveAgentTier(
  identity: AgentCallIdentity | undefined,
  eventLog: readonly AgentEventFrame[] | undefined,
): Resolved<AgentEventFrame> {
  if (eventLog === undefined) return { miss: { tier: 'agent', missing: 'no-agent-tier' } };
  if (identity?.runId === undefined) return { miss: { tier: 'agent', missing: 'no-join-key' } };
  const frames = eventLog.filter((f) => f.toolCallId === identity.toolCallId && f.runId === identity.runId);
  if (frames.length === 0) return { miss: { tier: 'agent', missing: 'no-agent-frame' } };
  if (frames.length > 1) return { miss: { tier: 'agent', missing: 'ambiguous-join', candidates: frames.map((f) => ({ ...f })) } };
  return frames[0]!;
}

/** The kernel tier's resolved payload. */
export interface KernelResolution {
  /** runtimeStageId of the anchor writer. */
  readonly writerId: string;
  /** runtimeStageIds of every commit in the R9 minimal set. */
  readonly commitIds: readonly string[];
  /** Stable, index-free stage ids parallel to `commitIds`. */
  readonly stageIds: readonly string[];
  /** `snapshot.runId` — `null` only when the snapshot predates fp 9.11.0 (field absent; see resolver header). */
  readonly runId: string | null;
  /** What the reader could not establish about the chain. */
  readonly limits: KernelSliceLimits;
}

/** The part of the reader's slice JSON the limits are read from. Structural, so no reader type is re-exported. */
interface ReportedSlice {
  readonly keysReadKind: string;
  readonly readsCoverage?: { readonly steps: number; readonly stepsWithReads: number };
  readonly nodes?: Readonly<
    Record<
      string,
      {
        readonly outsideInputs?: Omit<NonNullable<KernelSliceLimits['outsideInputs']>[number], 'commitId'>;
        readonly outsideInputGap?: NonNullable<KernelSliceLimits['outsideInputGaps']>[number]['reason'];
        readonly incompleteSources?: readonly string[];
        readonly preRunReads?: { readonly keys: readonly string[] };
        readonly preRunBase?: { readonly keys: readonly string[] };
        readonly preRunView?: { readonly keys: readonly string[] };
        readonly absentReads?: Omit<NonNullable<KernelSliceLimits['absentReads']>[number], 'commitId'>;
      }
    >
  >;
  readonly edges?: readonly { readonly overlap?: unknown; readonly basis?: unknown }[];
  readonly truncated?: { readonly byDepth: boolean; readonly byNodes: boolean };
  readonly notes?: readonly { readonly code: string; readonly detail: string }[];
}

/**
 * Everything the reader said its slice could not establish, in this library's
 * own plain shape. A field the reader left out is an empty answer here, never
 * a guess. This is the ONE place the reader's caveats are read: `why()` used to
 * keep the commit ids and drop every one of them, so a slice cut by its budget
 * or fed by an untracked input came back looking complete.
 */
export function sliceLimits(json: ReportedSlice): KernelSliceLimits {
  const nodes = Object.entries(json.nodes ?? {});
  const untracked = nodes.flatMap(([commitId, n]) => (n.incompleteSources !== undefined && n.incompleteSources.length > 0 ? [{ commitId, sources: [...n.incompleteSources] }] : []));
  const preRun = nodes.flatMap(([commitId, n]) => {
    const keys = [...new Set([...(n.preRunReads?.keys ?? []), ...(n.preRunBase?.keys ?? []), ...(n.preRunView?.keys ?? [])])];
    return keys.length > 0 ? [{ commitId, keys }] : [];
  });
  const absentReads = nodes.flatMap(([commitId, { absentReads: none }]) =>
    none === undefined ? [] : [{
      commitId,
      keys: [...none.keys],
      ...(none.elsewhere !== undefined && { elsewhere: none.elsewhere.map(({ key, path, writer }) => ({ key, path, writer })) }),
      ...(none.moreElsewhere !== undefined && { moreElsewhere: [...none.moreElsewhere] }),
    }]);
  const outsideInputs = nodes.flatMap(([commitId, n]) => {
    const input = n.outsideInputs;
    if (input === undefined || ((input.declared?.length ?? 0) === 0 && input.call === undefined)) return [];
    return [{
      commitId,
      ...(input.declared !== undefined && { declared: [...input.declared] }),
      ...(input.call !== undefined && { call: {
        targets: [...input.call.targets],
        ...(input.call.incomplete === true && { incomplete: true as const }),
      } }),
    }];
  });
  const outsideInputGaps = nodes.flatMap(([commitId, n]) =>
    n.outsideInputGap === undefined ? [] : [{ commitId, reason: n.outsideInputGap }]);
  return {
    ...(absentReads.length > 0 && { absentReads }),
    ...(outsideInputs.length > 0 && { outsideInputs }),
    ...(outsideInputGaps.length > 0 && { outsideInputGaps }),
    truncated: json.truncated !== undefined ? { byDepth: json.truncated.byDepth, byNodes: json.truncated.byNodes } : null,
    readsKind: json.keysReadKind,
    readsCoverage: json.readsCoverage !== undefined ? { steps: json.readsCoverage.steps, stepsWithReads: json.readsCoverage.stepsWithReads } : null,
    untracked,
    preRun,
    // `overlap`: a possible source. `basis`: the edge rests on nested rows, so the reader of the key may not
    // have read the part that changed. (`builtOn` is exact by the reader's own account, so it is not counted.)
    uncertainEdges: (json.edges ?? []).filter((e) => e.overlap !== undefined || e.basis !== undefined).length,
    notes: (json.notes ?? []).map((n) => ({ code: n.code, detail: n.detail })),
  };
}

/**
 * Did the reader report anything it could not establish?
 *
 * A run where NO step had a recorded read counts: the reader then cannot see
 * any dependency (its own formatter prints "reads were not recorded …
 * dependencies below are unknowable, NOT absent"), and every caveat that
 * depends on reads disappears with them — so zero coverage is the only sign
 * left. Some steps without reads is not a limit: a step may simply read nothing.
 */
export function sliceHasLimits(limits: KernelSliceLimits): boolean {
  return (
    limits.truncated !== null ||
    limits.readsCoverage === null ||
    limits.readsCoverage.stepsWithReads === 0 ||
    limits.untracked.length > 0 ||
    limits.preRun.length > 0 ||
    limits.uncertainEdges > 0 ||
    limits.notes.length > 0 ||
    (limits.absentReads?.length ?? 0) > 0 ||
    (limits.outsideInputs?.length ?? 0) > 0 ||
    (limits.outsideInputGaps?.length ?? 0) > 0
  );
}

/**
 * KERNEL tier — foottrace `sliceForKey` over the analysis flowchart's commit
 * log gives the R9 minimal dependency chain for the anchor `key`. An empty /
 * never-written slice is a `kernel-key-unresolved` miss (honest, never faked).
 */
export function resolveKernelTier(
  key: string | undefined,
  snapshot: RuntimeSnapshot | undefined,
): Resolved<KernelResolution> {
  if (snapshot === undefined) return { miss: { tier: 'kernel', missing: 'no-kernel-snapshot' } };
  if (key === undefined) return { miss: { tier: 'kernel', missing: 'kernel-key-unresolved' } };

  const { sliceForKey, keysReadFromExecutionTree, sliceToJSON } = engine(); // the run that left the snapshot loaded it
  const slice = sliceForKey(
    snapshot.commitLog,
    key,
    keysReadFromExecutionTree(snapshot.executionTree),
  );
  const json = sliceToJSON(slice);
  const nodes = json.nodes ?? {};
  const commitIds = Object.keys(nodes);
  if (json.missing || commitIds.length === 0) {
    return { miss: { tier: 'kernel', missing: 'kernel-key-unresolved' } };
  }
  const stageIds = commitIds.map((id) => nodes[id]!.stageId);
  // fp ≥9.11.0 stamps `snapshot.runId`; read defensively so a snapshot from an
  // older/duck-typed kernel degrades to the honest `null` fallback instead of
  // a crash — `why()` turns that into `flags.kernelRunIdAvailable: false`.
  const runId = (snapshot as { readonly runId?: string }).runId ?? null;
  return { writerId: json.writerId ?? '', commitIds, stageIds, runId, limits: sliceLimits(json) };
}
