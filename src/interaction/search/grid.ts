import type { Bounds, Point, Visit } from './bounds.js';

// Divide before multiplying so even a subnormal span keeps distinct endpoints.
// Monotonicity and the same mapping on both sides keep edge cells inclusive.
function slot(value: number, lo: number, hi: number, side: number): number {
  if (value <= lo) return 0;
  if (value >= hi) return side - 1;
  // A value just below hi can round to the whole span after subtraction.
  return Math.min(side - 1, Math.floor((value - lo) / (hi - lo) * side));
}

function cells(bounds: Bounds, side: number) {
  return {
    col: (x: number) => slot(x, bounds.x0, bounds.x1, side),
    row: (y: number) => slot(y, bounds.y0, bounds.y1, side),
  };
}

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

/** Only occupied cells allocate point lists. A forced infinite-radius search
 * still walks a bounded number of cells, independent of coordinate magnitude. */
export function grid(points: readonly Point[], bounds: Bounds): Visit {
  const side = Math.max(1, Math.ceil(Math.sqrt(points.length / 16)));
  const { col, row } = cells(bounds, side);
  const buckets = new Map<number, number[]>();
  points.forEach((point, index) => {
    const key = row(point.y) * side + col(point.x);
    const bucket = buckets.get(key);
    if (bucket) bucket.push(index);
    else buckets.set(key, [index]);
  });
  return query => {
    const { x0, y0, x1, y1 } = query.area;
    const right = col(x1), bottom = row(y1), left = col(x0);
    for (let y = row(y0); y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const bucket = buckets.get(y * side + x);
        if (bucket) for (const index of bucket) query.visit(index);
      }
    }
  };
}
