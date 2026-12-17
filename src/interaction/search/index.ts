import { boundsHold } from '../contains.js';
import { extent, gap, type Point, type Visit } from './bounds.js';
import { automaticStrategy, type Strategy } from './choose.js';
import { grid } from './grid.js';
import { kdTree } from './kdTree.js';
import { packTree } from './pack.js';
import type { PackedTree } from './packed.js';
import { nearestQuery } from './nearest.js';

export { radiusBounds, type Point } from './bounds.js';
export type { Strategy } from './choose.js';

/** Search the caller's validated snapshot, returning positions in the original
 * array. A mode changes candidate generation only, never the final predicate. */
export function pointSearch(points: readonly Point[], strategy: Strategy = 'auto', packed?: PackedTree) {
  const selected = strategy === 'auto' ? automaticStrategy(points.length) : strategy;
  const visit: Visit = selected === 'kd-tree' ? kdTree(packed ?? packTree(points))
    : selected === 'grid' ? grid(points, extent(points))
    : query => { for (let i = 0; i < points.length; i++) query.visit(i); };

  return {
    lastStrategy: selected,

    nearest(x: number, y: number, k: number, maxDistance: number, exclude: number): number[] {
      const { query, result } = nearestQuery(points, x, y, k, maxDistance, exclude);
      visit(query);
      return result();
    },

    box(x0: number, y0: number, x1: number, y1: number): number[] {
      const area = { x0, x1, y0, y1 };
      const result: number[] = [];
      visit({
        area, limit: 0, lowerBound: node => gap(area, node),
        visit(index) {
          if (boundsHold(area, points[index]!)) result.push(index);
        },
      });
      return selected === 'scan' ? result : result.sort((a, b) => a - b);
    },
  };
}
