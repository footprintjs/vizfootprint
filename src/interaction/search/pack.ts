import { sliceExtent, type Bounds, type Point } from './bounds.js';
import { boxLength, leaf, type PackedTree } from './packed.js';
import { partition } from './partition.js';

function positions(count: number) {
  const ids = new Uint32Array(count);
  for (let i = 0; i < count; i++) ids[i] = i;
  return ids;
}

function writeBox(boxes: Float64Array, slot: number, { x0, x1, y0, y1 }: Bounds) {
  const offset = slot * 4;
  boxes[offset] = x0;
  boxes[offset + 1] = x1;
  boxes[offset + 2] = y0;
  boxes[offset + 3] = y1;
}

/** Same median partitions as full preparation. A direct index materializes
 * only the branches a query reached. Zero is a valid coordinate in every box. */
export function lazyTree(points: readonly Point[], root: Bounds) {
  const ids = positions(points.length);
  const boxes = new Float64Array(boxLength(ids.length));
  const split = new Uint8Array(boxes.length / 4);
  writeBox(boxes, 0, root);
  function expand(slot: number, start: number, end: number, middle: number, bounds: Bounds) {
    if (split[slot]) return;
    const { x0, x1, y0, y1 } = bounds;
    partition(ids, start, end, middle, points, x1 - x0 >= y1 - y0);
    const left = 2 * slot + 1;
    writeBox(boxes, left, sliceExtent(points, start, middle, ids));
    writeBox(boxes, left + 1, sliceExtent(points, middle, end, ids));
    split[slot] = 1;
  }
  return { ids, boxes, expand };
}

/** One static build shared by pinned, sliced and worker preparation.
 * A slice ends between nodes. Once prepared, queries never partition this tree. */
export function* packSteps(points: readonly Point[], strategy: 'scan' | 'kd-tree'): Generator<void, PackedTree, void> {
  const ids = positions(points.length);
  // A prepared scan keeps the executor's cancellation contract but no tree.
  if (strategy === 'scan') return { ids, boxes: new Float64Array(0) };
  const boxes = new Float64Array(boxLength(ids.length));
  const pending = [{ start: 0, end: ids.length, slot: 0 }];
  let visited = 0;
  while (pending.length) {
    const { start, end, slot } = pending.pop()!;
    const bounds = sliceExtent(points, start, end, ids);
    const { x0, x1, y0, y1 } = bounds;
    writeBox(boxes, slot, bounds);
    if (!leaf(end - start, bounds)) {
      const middle = Math.floor((start + end) / 2);
      partition(ids, start, end, middle, points, x1 - x0 >= y1 - y0);
      const left = 2 * slot + 1;
      pending.push({ start, end: middle, slot: left }, { start: middle, end, slot: left + 1 });
    }
    visited += end - start;
    if (visited >= 65_536) {
      visited = 0;
      yield;
    }
  }
  return { ids, boxes };
}

export function packTree(points: readonly Point[], strategy: 'scan' | 'kd-tree' = 'kd-tree'): PackedTree {
  const steps = packSteps(points, strategy);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}
