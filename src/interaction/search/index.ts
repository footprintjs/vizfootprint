import { extent, gap, type Bounds, type Point, type Query, type Visit } from './bounds.js';
import { searchPolicy, type Selected, type Strategy } from './choose.js';
import { grid } from './grid.js';
import { kdTree, type PackedTree } from './kdTree.js';
import { nearestQuery } from './nearest.js';

export { radiusBounds, type Point } from './bounds.js';
export type { Strategy } from './choose.js';

/** Search the caller's validated snapshot, returning positions in the original
 * array. A mode changes candidate generation only, never the final predicate. */
export function pointSearch(points: readonly Point[], strategy: Strategy = 'auto', packed?: PackedTree) {
  let last: Selected = strategy === 'auto' ? 'scan' : strategy;
  let bounds: Bounds | undefined;
  let buckets: Visit | undefined, tree: Visit | undefined;
  const domain = () => bounds ??= extent(points);

  const choose = searchPolicy(points, strategy, domain);

  function visit(query: Query, wanted: number) {
    last = choose(query, wanted);
    if (last === 'grid') (buckets ??= grid(points, domain()))(query);
    else if (last === 'kd-tree') (tree ??= kdTree(points, packed))(query);
    else for (let i = 0; i < points.length; i++) query.visit(i);
  }

  return {
    get lastStrategy(): Selected { return last; },

    nearest(x: number, y: number, k: number, maxDistance: number, exclude: number): number[] {
      const { query, result } = nearestQuery(points, x, y, k, maxDistance, exclude);
      visit(query, k);
      return result();
    },

    box(x0: number, y0: number, x1: number, y1: number): number[] {
      const area = { x0, x1, y0, y1 };
      const result: number[] = [];
      visit({
        area, limit: 0, lowerBound: node => gap(area, node),
        visit(index) {
          const point = points[index]!;
          if (point.x >= x0 && point.x <= x1 && point.y >= y0 && point.y <= y1) result.push(index);
        },
      }, points.length);
      return last === 'scan' ? result : result.sort((a, b) => a - b);
    },
  };
}
