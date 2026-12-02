import type { OrderedHistory } from './journal.js';
import type { Entry } from './types.js';

/** Native entries at their original offsets. The public history projects acts without exposing these rows. */
export const nativeEntries = new WeakMap<OrderedHistory, readonly Entry[]>();

/** Native basis for protected readers without invoking public history accessors. */
type HistoryView = Pick<OrderedHistory, 'session' | 'identity' | 'lineage' | 'complete' | 'length' | 'at' | 'witness'>;
export const nativeHistoryOwners = new WeakMap<OrderedHistory, Readonly<HistoryView & {
  log: OrderedHistory['session']['log'];
  entries: readonly Entry[];
}>>();
