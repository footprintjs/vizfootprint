import { boundsHold } from '../../interaction/contains.js';
import type { Bounds, Point } from '../../interaction/search/bounds.js';
import { automaticStrategy } from '../../interaction/search/choose.js';
import { boxLength, leaf, readBox, type PackedTree } from '../../interaction/search/packed.js';

/** Bounds used for pruning must contain all descendants. A permutation alone cannot prove this. */
export function validateTree(points: readonly Point[], packed: PackedTree) {
  const { ids, boxes } = packed;
  const scan = automaticStrategy(points.length) === 'scan';
  if (
    !(ids instanceof Uint32Array) ||
    !(boxes instanceof Float64Array) ||
    ids.length !== points.length ||
    boxes.length !== (scan ? 0 : boxLength(points.length))
  ) {
    throw new Error('Wrong point index shape');
  }

  if (scan) {
    if (ids.some((id, i) => id !== i)) throw new Error('Invalid point index position');
    return;
  }
  const seen = new Uint8Array(points.length);
  function check(slot: number, start: number, end: number, parent?: Bounds): void {
    const box = readBox(boxes, slot);
    if (parent && !(parent.x0 <= box.x0 && box.x1 <= parent.x1 && parent.y0 <= box.y0 && box.y1 <= parent.y1)) {
      throw new Error('Invalid point index branch');
    }
    if (!leaf(end - start, box)) {
      const middle = Math.floor((start + end) / 2);
      check(2 * slot + 1, start, middle, box);
      check(2 * slot + 2, middle, end, box);
      return;
    }
    for (let i = start; i < end; i++) {
      const id = ids[i]!;
      if (id >= points.length || seen[id]) throw new Error('Invalid point index position');
      seen[id] = 1;
      if (!boundsHold(box, points[id]!)) throw new Error('Invalid point index leaf');
    }
  }

  check(0, 0, ids.length);
}
