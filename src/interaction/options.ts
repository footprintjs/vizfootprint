import type { Strategy } from './search/choose.js';

export function checkDistance(value: number): void {
  if (typeof value !== 'number' || !(value >= 0)) throw new RangeError('Expected a nonnegative distance');
}

export function checkCount(k: number) {
  if (!Number.isSafeInteger(k) || k < 1 || k > 256) throw new RangeError('Expected k from 1 to 256');
}

export function checkStrategy(strategy: Strategy) {
  if (!['auto', 'scan', 'grid', 'kd-tree'].includes(strategy)) throw new RangeError('Unknown point search strategy');
}
