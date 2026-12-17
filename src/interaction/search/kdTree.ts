import type { Bounds, Query, Visit } from './bounds.js';
import { leaf, readBox, type PackedTree } from './packed.js';

/** Read the packed arrays directly. A query allocates no child nodes and
 * never changes the index, even on its first visit to a different region. */
export function kdTree({ ids, boxes }: PackedTree): Visit {
  const root = readBox(boxes, 0);
  function walk(slot: number, start: number, end: number, bounds: Bounds, query: Query): void {
    if (leaf(end - start, bounds)) {
      for (let i = start; i < end; i++) query.visit(ids[i]!);
      return;
    }
    const left = 2 * slot + 1;
    const middle = Math.floor((start + end) / 2);
    const a = readBox(boxes, left), b = readBox(boxes, left + 1);
    const first = query.lowerBound(a), second = query.lowerBound(b);
    // Check the far half against the tighter limit after the near half.
    // The equality at the boundary preserves every kth-distance tie.
    if (first <= second) {
      if (first <= query.limit) walk(left, start, middle, a, query);
      if (second <= query.limit) walk(left + 1, middle, end, b, query);
    } else {
      if (second <= query.limit) walk(left + 1, middle, end, b, query);
      if (first <= query.limit) walk(left, start, middle, a, query);
    }
  }

  return query => {
    if (query.lowerBound(root) <= query.limit) walk(0, 0, ids.length, root, query);
  };
}
