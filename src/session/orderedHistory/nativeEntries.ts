import type { OrderedHistory } from './journal.js';
import type { Entry } from './types.js';

/** Native entries at their original offsets. The public history projects acts without exposing these rows. */
export const nativeEntries = new WeakMap<OrderedHistory, readonly Entry[]>();
