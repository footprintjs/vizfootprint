import { boundsHold } from '../contains.js';
import type { Bounds, Point } from './bounds.js';

function fraction(start: number, end: number, lo: number, hi: number) {
  if (start > hi || end < lo) return 0;
  if (lo === hi) return 1;
  return (Math.min(end, hi) - Math.max(start, lo)) / (hi - lo);
}

/** For a broad query, one source-order pass avoids an index walk and ordering.
 * Use overlap fractions per axis to handle collapsed and subnormal extents. */
export function broad(area: Bounds, root: Bounds) {
  return fraction(area.x0, area.x1, root.x0, root.x1) *
    fraction(area.y0, area.y1, root.y0, root.y1) >= 1 / 8;
}

/** The envelope can be tiny but hold most of a cluster. Probe this request
 * only. Never let a sample select the index for later queries. A prime count
 * avoids stepping by the same power-of-two stride as a regular grid. */
export function crowded(area: Bounds, points: readonly Point[]) {
  const probes = 127;
  let hits = 0;
  for (let i = 0; i < probes; i++) {
    const at = Math.floor((i + 0.5) * points.length / probes);
    if (boundsHold(area, points[at]!) && ++hits * 8 >= probes) return true;
  }
  return false;
}

export function scanBox(points: readonly Point[], area: Bounds) {
  const result: number[] = [];
  for (let i = 0; i < points.length; i++) {
    if (boundsHold(area, points[i]!)) result.push(i);
  }
  return result;
}

/** A narrow window may still enclose a dense cluster. Restore source order
 * with one byte per point when the output itself is already large. */
export function sourceOrder(hits: number[], count: number) {
  if (hits.length < 128 || hits.length * 32 < count) return hits.sort((a, b) => a - b);
  const membership = new Uint8Array(count);
  for (const i of hits) membership[i] = 1;
  let next = 0;
  for (let i = 0; i < count; i++) if (membership[i]) hits[next++] = i;
  return hits;
}
