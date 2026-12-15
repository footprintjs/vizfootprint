import type { Actor } from '../../cause/index.js';
import type { HistorySource } from '../historyGrant.js';

/** The small public projection. No clause values, run details or parent handles. */
export interface HistoryStep {
  readonly id: string;
  readonly viewId: string;
  readonly field: string;
  readonly actor: Actor;
}

/** A host may already have a parent index in another store. Its rows belong to
 * one immutable history. Replace the grant when its generation changes. */
export interface HistoryIndex {
  cursor(): string | null;
  lookup(id: string, signal?: AbortSignal): HistoryRow | undefined | Promise<HistoryRow | undefined>;
}
export interface HistoryRow extends HistoryStep {
  readonly parent: string | null;
}

export type HistoryPageSource = HistorySource | HistoryIndex;

/** The trusted host supplies the same immutable object until authority changes.
 * Its revision covers the reader, policy, data and history generation. */
export interface HistoryPageGrant {
  readonly source: HistoryPageSource;
  readonly revision: string;
  allows(step: HistoryStep): boolean;
}

export type HistoryPage =
  | { readonly ok: true; readonly steps: readonly HistoryStep[]; readonly more: boolean }
  | { readonly ok: false; readonly reason: 'invalid-limit' | 'unavailable' | 'busy' | 'cancelled' };

export interface HistoryPages {
  /** Newest first, starting at the captured cursor, then following its parents. */
  page(limit?: number, signal?: AbortSignal): Promise<HistoryPage>;
  current(): boolean;
  close(): void;
}
