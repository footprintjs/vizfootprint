import type { XPosition } from './geometry.js';

/** The first index where a monotone test passes, or end if none passes. */
function first(end: number, matches: (i: number) => boolean): number {
  let start = 0;
  while (start < end) {
    const middle = Math.floor((start + end) / 2);
    if (matches(middle)) end = middle;
    else start = middle + 1;
  }
  return start;
}

/** runGeometry already orders the dates. Keep the first key at the minimum distance,
 * including distinct ISO strings for the same instant and exact midpoint ties. */
export function snapDate(positions: readonly XPosition[], epoch: number): XPosition | null {
  if (positions.length === 0) return null;
  if (!Number.isFinite(epoch)) return positions[0]!;
  const right = first(positions.length, i => positions[i]!.at >= epoch);
  if (right === 0) return positions[0]!;
  const distance = (i: number) => Math.abs(positions[i]!.at - epoch);
  const best = distance(right - 1);
  if (right < positions.length && distance(right) < best) return positions[right]!;
  // On the left, distance decreases towards the insertion point. Search its
  // last plateau rather than walking back through potentially many equal dates.
  return positions[first(right - 1, i => distance(i) <= best)]!;
}
