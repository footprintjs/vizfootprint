import { boundsHold } from '../contains.js';
import { cells } from './cells.js';
import type { Bounds, Point } from './bounds.js';

// Keep the sketch small. A biased sample can only affect traversal cost,
// never the exact tests or output order of the selected search.
export function density(points: readonly Point[], bounds: Bounds) {
  const { col, row } = cells(bounds, 8);
  const counts = new Uint8Array(64);
  const slot = (point: Point) => row(point.y) * 8 + col(point.x);
  const sample = Array.from({ length: 128 }, (_, i) => points[Math.floor((i + 0.5) * points.length / 128)]!);
  for (const point of sample) counts[slot(point)]!++;
  return {
    concentrated: counts.some(count => count >= 16),
    dense: (point: Point) => counts[slot(point)]! >= 16,
    crowded(area: Bounds) {
      let hits = 0;
      for (const point of sample) if (boundsHold(area, point) && ++hits >= 16) return true;
      return false;
    },
  };
}
