import type { Bounds } from './bounds.js';

/** Source positions and per-node boxes in binary heap order. Transferring these
 * two buffers never exposes the caller's rows or changes the ordering contract. */
export interface PackedTree {
  readonly ids: Uint32Array;
  readonly boxes: Float64Array;
}

const LEAF_SIZE = 16;

export function boxLength(count: number): number {
  const levels = Math.max(0, Math.ceil(Math.log2(count / LEAF_SIZE)));
  return (2 ** (levels + 1) - 1) * 4;
}

export function readBox(boxes: Float64Array, slot: number): Bounds {
  const i = slot * 4;
  return { x0: boxes[i]!, x1: boxes[i + 1]!, y0: boxes[i + 2]!, y1: boxes[i + 3]! };
}

/** A coincident group can never be pruned by splitting it. */
export function leaf(count: number, b: Bounds): boolean {
  return count <= LEAF_SIZE || (b.x0 === b.x1 && b.y0 === b.y1);
}
