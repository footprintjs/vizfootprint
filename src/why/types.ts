/**
 * L6 — why (`vizfootprint/why`) · shared types.
 *
 * `why(target)` answers "why is this value what it is?" as a MACHINE-SHAPED
 * cross-tier dependency set (ids + tier/role tags, never prose — the
 * hcifootprint lesson: a triage surface consumes structure, not a paragraph).
 * It is NOT a new algorithm — it is a JOIN over slicers that already exist,
 * promoted from `spikes/x3-why-join/whyJoin.ts`:
 *   - viz    : the cause-tagged commit(s), addressed by the FIRST-CLASS
 *              `CommitRecord.correlationId` field (D20 — the commit `id` is
 *              identity-only, never overloaded as the join key);
 *   - agent  : the tool-call frame, addressed by the anchor's persisted
 *              native `(runId, toolCallId)` identity. The resolver
 *              consumes a typed RECORD SHAPE ({@link AgentEventFrame}), never
 *              the host agent package — af stays a devDep;
 *   - kernel : foottrace `sliceForKey` over the analysis flowchart's commit
 *              log — the R9 minimal dependency chain for the anchor key.
 *
 * Generalised off the spike's hard-coded `'rowCount'` (adjudication C2): a
 * {@link WhyTarget} names EITHER a materialised COLUMN or a SCALAR/hypothesis
 * (ledger) row, so `why(target)` is proven over TWO target kinds, not one key.
 */

import type { RuntimeSnapshot } from 'footprintjs';
export type { Tier, TierCommitKind, CommitResponse, TierCommit, ClauseTravel, AgentEventFrame, CorrelationEnvelope } from './types/records.js';
export type { WhyTarget, WhyFlags, DroppedRef, RelatedCommitKind, RelatedCommit, CrossTierMiss } from './types/requests.js';
export type { KernelSliceLimits, CrossTierSlice, WhyTargetMiss, WhyResult } from './types/result.js';
export type { WhySources } from './types/sources.js';

export type { RuntimeSnapshot };
