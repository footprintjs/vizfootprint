import { expect, it } from 'vitest';
import { pointSearch, type Point } from './index.js';

// Independent reference: no index, heap, envelope, clipping or pruning.
function reference(points: readonly Point[], x: number, y: number, k: number, radius: number, exclude: number) {
  const ordered = points.map((p, index) => ({ index, d: Math.hypot(p.x - x, p.y - y) }))
    .filter(hit => hit.index !== exclude && hit.d <= radius)
    .sort((a, b) => a.d - b.d || a.index - b.index);
  const end = ordered[k - 1]?.d ?? Infinity;
  return ordered.filter(hit => hit.d <= end).map(hit => hit.index);
}

it('matches a full ordering for random coordinates, duplicate axes, exact ties and repeated queries', () => {
  let state = 192401;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  for (const width of [8, 200, 1e9]) {
    const value = () => Math.floor((2 * random() - 1) * width);
    const points = Object.freeze(Array.from({ length: 1_025 }, () => Object.freeze({ x: value(), y: value() })));
    const modes = (['scan', 'grid', 'kd-tree', 'auto'] as const).map(mode => pointSearch(points, mode));
    for (let i = 0; i < 64; i++) {
      const x = value(), y = value();
      const point = points[i]!;
      const args = [x, y, 1 + (i * i) % 256,
        [Infinity, 0, random() * width, Math.hypot(point.x - x, point.y - y)][i % 4]!,
        i % 2 ? -1 : i] as const;
      const ordered = reference(points, ...args);
      const x0 = Math.min(x, point.x), y0 = Math.min(y, point.y);
      const x1 = Math.max(x, point.x), y1 = Math.max(y, point.y);
      const box = points.flatMap((p, j) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 ? [j] : []);
      for (const search of modes) {
        expect(search.nearest(...args)).toEqual(ordered);
        expect(search.box(x0, y0, x1, y1)).toEqual(box);
      }
    }
  }
});
