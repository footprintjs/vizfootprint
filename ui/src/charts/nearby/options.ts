import type { NearbyInput } from './types.js';

/** Match the point-index limits before dispatch, without building an index during render. */
export function validateNearby({ createIndex, k = 1, maxDistance = 12, strategy = 'auto', mode = 'nearest' }: NearbyInput) {
  if (typeof createIndex !== 'function') throw new TypeError('Expected nearby.createIndex to be a function');
  if (!Number.isSafeInteger(k) || k < 1 || k > 256) throw new RangeError('Expected k from 1 to 256');
  if (typeof maxDistance !== 'number' || !(maxDistance >= 0)) throw new RangeError('Expected a nonnegative distance');
  if (!['auto', 'scan', 'grid', 'kd-tree'].includes(strategy)) throw new RangeError('Unknown point search strategy');
  if (!['nearest', 'box', 'radius', 'lasso'].includes(mode)) throw new RangeError('Unknown nearby pick mode');
}
