import { extent, gap, type Bounds, type Point, type Query, type Visit } from './bounds.js';
import { clustered, grid } from './grid.js';
import { kdTree } from './kdTree.js';
import { nearestQuery } from './nearest.js';

export { radiusBounds, type Point } from './bounds.js';
export type Strategy = 'auto' | 'scan' | 'grid' | 'kd-tree';
type Selected = Exclude<Strategy, 'auto'>;

function fraction(lo: number, hi: number, from: number, to: number) {
  if (hi < from || lo > to) return 0;
  if (from === to) return 1;
  return (Math.min(to, hi) - Math.max(from, lo)) / (to - from);
}

/** A tiny rectangle can hold most of a dense cluster. Sample only to choose
 * the traversal. The final predicate still sees every candidate. */
function manyHits(points: readonly Point[], area: Bounds): boolean {
  const step = points.length / 128;
  let hits = 0;
  for (let i = 0; i < 128; i++) {
    const { x, y } = points[Math.floor((i + 0.5) * step)]!;
    if (x >= area.x0 && x <= area.x1 && y >= area.y0 && y <= area.y1 && ++hits >= 16) return true;
  }
  return false;
}

/** Search the caller's validated snapshot, returning positions in the original
 * array. A mode changes candidate generation only, never the final predicate. */
export function pointSearch(points: readonly Point[], strategy: Strategy = 'auto') {
  let last: Selected = strategy === 'auto' ? 'scan' : strategy;
  let bounds: Bounds | undefined, skewed: boolean | undefined;
  let buckets: Visit | undefined, tree: Visit | undefined;
  const domain = () => bounds ??= extent(points);

  function choose(area: Bounds, wanted: number): Selected {
    if (strategy !== 'auto') return strategy;
    if (points.length < 512) return 'scan';
    const { x0, x1, y0, y1 } = domain();
    const coverage = fraction(area.x0, area.x1, x0, x1) * fraction(area.y0, area.y1, y0, y1);
    // A nearest query can narrow its own search even when the radius is infinite.
    if (coverage >= 1 / 8) return wanted >= points.length / 8 ? 'scan' : 'kd-tree';
    skewed ??= clustered(points, domain());
    if (!skewed) return 'grid';
    return wanted === points.length && manyHits(points, area) ? 'scan' : 'kd-tree';
  }

  function visit(query: Query, wanted: number) {
    last = choose(query.area, wanted);
    if (last === 'grid') (buckets ??= grid(points, domain()))(query);
    else if (last === 'kd-tree') (tree ??= kdTree(points))(query);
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
