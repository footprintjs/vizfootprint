import { gap, radiusBounds, type Point, type Query } from './bounds.js';

type Hit = { index: number; distance: number };

/** Keep the k closest hits in a max heap. Ties outside it belong only to the
 * current kth distance and expire together when that distance shrinks. */
export function nearestQuery(points: readonly Point[], x: number, y: number, k: number, maxDistance: number, exclude: number) {
  const origin = { x0: x, y0: y, x1: x, y1: y };
  const hits: Hit[] = [];
  const ties: Hit[] = [];

  function insert(hit: Hit) {
    let child = hits.length;
    while (child > 0) {
      const parent = (child - 1) >>> 1;
      if (hits[parent]!.distance >= hit.distance) break;
      hits[child] = hits[parent]!;
      child = parent;
    }
    hits[child] = hit;
  }

  function replace(hit: Hit) {
    const old = hits[0]!;
    let parent = 0;
    while (2 * parent + 1 < hits.length) {
      let child = 2 * parent + 1;
      if (child + 1 < hits.length && hits[child + 1]!.distance > hits[child]!.distance) child++;
      if (hits[child]!.distance <= hit.distance) break;
      hits[parent] = hits[child]!;
      parent = child;
    }
    hits[parent] = hit;
    if (old.distance === hits[0]!.distance) ties.push(old);
    else ties.length = 0;
  }

  const query: Query = {
    focus: { x, y },
    area: radiusBounds(x, y, maxDistance),
    lowerBound: bounds => gap(origin, bounds),
    get limit() { return hits.length === k ? hits[0]!.distance : maxDistance; },
    visit(index) {
      if (index === exclude) return;
      const point = points[index]!;
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance > query.limit) return;
      const hit = { index, distance };
      if (hits.length < k) insert(hit);
      else if (distance === hits[0]!.distance) ties.push(hit);
      else replace(hit);
    },
  };
  return {
    query,
    result: () => hits.concat(ties).sort((a, b) => a.distance - b.distance || a.index - b.index).map(hit => hit.index),
  };
}
