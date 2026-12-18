import type { Bounds, Query, Visit } from './bounds.js';
import { leaf, readBox, type PackedTree } from './packed.js';

interface Tree extends PackedTree {
  /** Only lazy direct indexes need to materialize children during descent. */
  expand?(slot: number, start: number, end: number, middle: number, bounds: Bounds): void;
}

export function kdTree({ ids, boxes, expand }: Tree): Visit {
  const root = readBox(boxes, 0);
  function walk(slot: number, start: number, end: number, bounds: Bounds, query: Query): void {
    const { area } = query;
    if (query.take && area.x0 <= bounds.x0 && bounds.x1 <= area.x1 &&
        area.y0 <= bounds.y0 && bounds.y1 <= area.y1) {
      query.take(ids, start, end);
      return;
    }
    if (leaf(end - start, bounds)) {
      for (let i = start; i < end; i++) query.visit(ids[i]!);
      return;
    }
    const left = 2 * slot + 1;
    const middle = Math.floor((start + end) / 2);
    expand?.(slot, start, end, middle, bounds);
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
