/**
 * L6 — the three TIER-RESOLVERS. Each is a pure function over ONE tier's inputs;
 * `why()` (in `./why.ts`) composes them. None of them post-processes a trace —
 * they read structure gathered during the run.
 */

import type { AgentCallIdentity, CommitRecord } from '../log/index.js';
import type { AgentEventFrame, CrossTierMiss, KernelSliceLimits, RunSlice, RunTrace } from './types.js';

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
export interface KernelResolution extends RunSlice {
  /** The name of the run. `null` where the run has none, so its steps cannot be told apart from those of another run. */
  readonly runId: string | null;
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
 * KERNEL tier: the steps of the run that led to the value under `key`. The run answers that itself (`RunTrace.leadTo`).
 * A key that no step wrote is a `kernel-key-unresolved` miss, never an empty chain.
 */
export function resolveKernelTier(key: string | undefined, trace: RunTrace | undefined): Resolved<KernelResolution> {
  if (trace === undefined) return { miss: { tier: 'kernel', missing: 'no-kernel-snapshot' } };
  const led = key === undefined ? undefined : trace.leadTo(key);
  return led === undefined ? { miss: { tier: 'kernel', missing: 'kernel-key-unresolved' } } : { ...led, runId: trace.runId };
}
