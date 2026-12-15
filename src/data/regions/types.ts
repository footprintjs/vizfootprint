import type { ExecutionOptions } from '../executeBySize.js';
import type { ProfileSourceRef } from '../profile/types.js';
import type { ResolvedEngine } from '../types.js';

/** A host-approved source and subset. Every engine counts distinct text keys in the same scope. */
export interface RegionQuery {
  readonly source: ProfileSourceRef;
  readonly selectionRef: string;
  readonly key: string;
  readonly field: string;
}
export interface RegionCounts {
  readonly query: RegionQuery;
  readonly complete: true;
  readonly total: number;
  readonly unlocated: number;
  readonly data: readonly { readonly region: string; readonly value: number }[];
}
export interface RegionAdapter {
  count(query: RegionQuery, signal?: AbortSignal): RegionCounts | Promise<RegionCounts>;
}
export interface RegionOptions extends ExecutionOptions<RegionAdapter> {}
export interface RegionResult extends RegionCounts {
  readonly engine: ResolvedEngine;
}
