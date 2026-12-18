import { boundsHold } from '../contains.js';
import { broad, crowded, scanBox, sourceOrder } from './area.js';
import { extent, gap, type Bounds, type Point, type Visit } from './bounds.js';
import { automaticStrategy, type Strategy } from './choose.js';
import { grid } from './grid.js';
import { kdTree } from './kdTree.js';
import { lazyTree, packTree } from './pack.js';
import { readBox, type PackedTree } from './packed.js';
import { nearestQuery } from './nearest.js';

export { radiusBounds, type Point } from './bounds.js';
export type { Strategy } from './choose.js';

/** Search the caller's validated snapshot, returning positions in the original
 * array. A mode changes candidate generation only, never the final predicate. */
export function pointSearch(points: readonly Point[], strategy: Strategy = 'auto', packed?: PackedTree) {
  const selected = strategy === 'auto' ? automaticStrategy(points.length) : strategy;
  let root: Bounds | undefined;
  const bounds = () => root ??= packed ? readBox(packed.boxes, 0) : extent(points);
  let tree: Visit | undefined;
  const visit: Visit = selected === 'scan' ? query => {
    for (let i = 0; i < points.length; i++) query.visit(i);
  } : selected === 'grid' ? grid(points, bounds())
    : packed ? kdTree(packed)
    : strategy === 'kd-tree' ? kdTree(packTree(points))
    : query => (tree ??= kdTree(lazyTree(points, bounds())))(query);

  return {
    lastStrategy: selected,

    nearest(x: number, y: number, k: number, maxDistance: number, exclude: number): number[] {
      const { query, result } = nearestQuery(points, x, y, k, maxDistance, exclude);
      visit(query);
      return result();
    },

    box(x0: number, y0: number, x1: number, y1: number): number[] {
      const area = { x0, x1, y0, y1 };
      if (selected === 'scan' || (strategy === 'auto' && (broad(area, bounds()) || crowded(area, points)))) {
        return scanBox(points, area);
      }
      const result: number[] = [];
      visit({
        area, limit: 0, lowerBound: node => gap(area, node),
        take(ids, start, end) {
          for (let i = start; i < end; i++) result.push(ids[i]!);
        },
        visit(index) {
          if (boundsHold(area, points[index]!)) result.push(index);
        },
      });
      return sourceOrder(result, points.length);
    },
  };
}
