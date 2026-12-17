import type { Bounds, Point, Query, Visit } from './bounds.js';

type Node = { bounds: Bounds; start: number; end: number; slot: number; children?: [Node, Node] };

/** Partition one contiguous slice at a fixed rank. Equal coordinates may go
 * either way. The query keeps boundary ties and restores source order. */
function partition(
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

export interface PackedTree {
  readonly ids: Uint32Array;
  readonly boxes: Float64Array;
}

const LEAF_SIZE = 16;

// Implicit binary heap offsets keep references out of the transferable buffers.
export function boxLength(count: number) {
  const levels = Math.max(0, Math.ceil(Math.log2(count / LEAF_SIZE)));
  return (2 ** (levels + 1) - 1) * 4;
}

export function tree(points: readonly Point[], packed?: PackedTree) {
  const ids = packed?.ids ?? new Uint32Array(points.length);
  if (!packed) for (let i = 0; i < ids.length; i++) ids[i] = i;

  function node(start: number, end: number, slot: number): Node {
    if (packed) {
      const b = packed.boxes, i = slot * 4;
      return { start, end, slot, bounds: { x0:b[i]!, x1:b[i+1]!, y0:b[i+2]!, y1:b[i+3]! } };
    }
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = start; i < end; i++) {
      const p = points[ids[i]!]!;
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
    return { start, end, slot, bounds: { x0, x1, y0, y1 } };
  }

  function split(current: Node): [Node, Node] | undefined {
    const { start, end, slot, bounds } = current;
    const width = bounds.x1 - bounds.x0, height = bounds.y1 - bounds.y0;
    if (end - start <= LEAF_SIZE || (width === 0 && height === 0)) return;
    if (!current.children) {
      const middle = Math.floor((start + end) / 2);
      if (!packed) partition(ids, start, end, middle, points, width >= height);
      current.children = [node(start, middle, 2 * slot + 1), node(middle, end, 2 * slot + 2)];
    }
    return current.children;
  }
  return { ids, split, root: node(0, ids.length, 0) };
}

export function kdTree(points: readonly Point[], packed?: PackedTree): Visit {
  const { root, ids, split } = tree(points, packed);
  function walk(current: Node, query: Query): void {
    const children = split(current);
    if (!children) {
      for (let i = current.start; i < current.end; i++) query.visit(ids[i]!);
      return;
    }
    const [left, right] = children;
    const a = query.lowerBound(left.bounds), b = query.lowerBound(right.bounds);
    if (Math.min(a, b) <= query.limit) walk(a <= b ? left : right, query);
    // Recheck after visiting the near branch. Keep equality for kth ties.
    if (Math.max(a, b) <= query.limit) walk(a <= b ? right : left, query);
  }

  return query => {
    if (query.lowerBound(root.bounds) <= query.limit) walk(root, query);
  };
}
