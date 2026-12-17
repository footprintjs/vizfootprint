import type { Point } from './bounds.js';

/** Partition one contiguous slice at a fixed rank. Equal coordinates may go
 * either way. The query keeps boundary ties and restores source order. */
export function partition(
  ids: Uint32Array, start: number, end: number, middle: number,
  points: readonly Point[], alongX: boolean,
) {
  const value = (id: number) => alongX ? points[id]!.x : points[id]!.y;
  let budget = 5 * (end - start);
  for (;;) {
    budget -= end - start;
    if (budget < 0) {
      // Avoid quadratic work when the pivots are badly skewed. Sort only the remaining slice.
      ids.subarray(start, end).sort((a, b) => value(a) - value(b));
      return;
    }
    // Median of three keeps the usual monotone and clustered inputs cheap.
    const a = value(ids[start]!), b = value(ids[Math.floor((start + end) / 2)]!), c = value(ids[end - 1]!);
    const pivot = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
    let i = start, j = end - 1;
    while (i <= j) {
      while (value(ids[i]!) < pivot) i++;
      while (value(ids[j]!) > pivot) j--;
      if (i <= j) {
        const temp = ids[i]!;
        ids[i++] = ids[j]!;
        ids[j--] = temp;
      }
    }
    // The cut is between [start, j] and [i, end). A skipped midpoint equals the pivot.
    if (middle <= j) end = j + 1;
    else if (middle > i) start = i;
    else return;
  }
}
