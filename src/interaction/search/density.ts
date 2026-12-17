import { cells } from './cells.js';
import type { Bounds, Point } from './bounds.js';

/** Use a fixed-size density sketch before deciding whether to build the grid. */
export function clustered(points: readonly Point[], bounds: Bounds): boolean {
  const { col, row } = cells(bounds, 8);
  const counts = new Uint32Array(64);
  let occupied = 0;
  for (const p of points) {
    const key = row(p.y) * 8 + col(p.x);
    const count = counts[key]! + 1;
    counts[key] = count;
    if (count === 1) occupied++;
    if (count > points.length / 8) return true;
  }
  return occupied < 32;
}
