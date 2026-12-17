import type { Point } from '../../interaction/search/bounds.js';
import { boxLength, tree, type PackedTree } from '../../interaction/search/kdTree.js';

/** Keep the existing partition rules. Pause between splits, never inside one. */
export function* packSteps(points: readonly Point[]): Generator<void, PackedTree, void> {
  const { root, split, ids } = tree(points);
  const boxes = new Float64Array(boxLength(ids.length));
  const pending = [root];
  let visited = 0;
  while (pending.length) {
    const current = pending.pop()!;
    const { x0, x1, y0, y1 } = current.bounds;
    boxes.set([x0, x1, y0, y1], current.slot * 4);
    const children = split(current);
    if (children) pending.push(...children);
    visited += current.end - current.start;
    if (visited >= 65_536) {
      visited = 0;
      yield;
    }
  }
  return { ids, boxes };
}

export function packTree(points: readonly Point[]): PackedTree {
  const steps = packSteps(points);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Bounds used for pruning must contain all descendants. A permutation alone cannot prove this. */
export function validateTree(points: readonly Point[], packed: PackedTree) {
  const { ids, boxes } = packed;
  if (
    !(ids instanceof Uint32Array) ||
    !(boxes instanceof Float64Array) ||
    ids.length !== points.length ||
    boxes.length !== boxLength(points.length)
  ) {
    throw new Error('Wrong point index shape');
  }
  const seen = new Uint8Array(points.length);
  const { root, split } = tree(points, packed);
  const pending = [root];
  while (pending.length) {
    const current = pending.pop()!;
    const { x0, x1, y0, y1 } = current.bounds;
    const children = split(current);
    if (children) {
      for (const child of children) {
        const b = child.bounds;
        if (!(x0 <= b.x0 && b.x1 <= x1 && y0 <= b.y0 && b.y1 <= y1)) {
          throw new Error('Invalid point index branch');
        }
        pending.push(child);
      }
    } else {
      for (let i = current.start; i < current.end; i++) {
        const id = ids[i]!;
        if (id >= points.length || seen[id]) throw new Error('Invalid point index position');
        seen[id] = 1;
        const { x, y } = points[id]!;
        if (!(x0 <= x && x <= x1 && y0 <= y && y <= y1)) throw new Error('Invalid point index leaf');
      }
    }
  }
}
