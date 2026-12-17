import { checkCount, checkDistance, checkStrategy } from '../../interaction/options.js';
import type { MarkPickerOptions } from './types.js';

/** Match the point-index limits before dispatch, without building an index during render. */
export function validateNearby({ createIndex, k = 1, maxDistance = 12, strategy = 'auto', mode = 'nearest' }: MarkPickerOptions) {
  if (typeof createIndex !== 'function') throw new TypeError('Expected nearby.createIndex to be a function');
  checkCount(k);
  checkDistance(maxDistance);
  checkStrategy(strategy);
  if (!['nearest', 'box', 'radius', 'lasso'].includes(mode)) throw new RangeError('Unknown nearby pick mode');
}
