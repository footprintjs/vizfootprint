import type { OrderedHistory } from './journal.js';
import type { Entry } from './types.js';

/** Native entries at their original offsets. The public history projects acts without exposing these rows. */
export const nativeEntries = new WeakMap<OrderedHistory, readonly Entry[]>();

/** Immutable native basis for preview without invoking public history accessors. */
export const nativeHistoryOwners = new WeakMap<OrderedHistory, Readonly<{
  session: OrderedHistory['session'];
  log: OrderedHistory['session']['log'];
  entries: readonly Entry[];
  lineage: string;
}>>();
