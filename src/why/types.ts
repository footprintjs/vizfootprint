// Implementation and design notes in types/README.md.
import type { RuntimeSnapshot } from 'footprintjs';
export type { Tier, TierCommitKind, CommitResponse, TierCommit, ClauseTravel, AgentEventFrame, CorrelationEnvelope } from './types/records.js';
export type { WhyTarget, WhyFlags, DroppedRef, RelatedCommitKind, RelatedCommit, CrossTierMiss } from './types/requests.js';
export type { KernelSliceLimits, CrossTierSlice, WhyTargetMiss, WhyResult } from './types/result.js';
export type { WhySources } from './types/sources.js';

export type { RuntimeSnapshot };
