import type { Bounds } from './bounds.js';

// Divide before multiplying so even a subnormal span keeps distinct endpoints.
// Monotonicity and the same mapping on both sides keep edge cells inclusive.
function slot(value: number, lo: number, hi: number, side: number): number {
  if (value <= lo) return 0;
  if (value >= hi) return side - 1;
  // A value just below hi can round to the whole span after subtraction.
  return Math.min(side - 1, Math.floor((value - lo) / (hi - lo) * side));
}

export function cells(bounds: Bounds, side: number, rows = side) {
  return {
    col: (x: number) => slot(x, bounds.x0, bounds.x1, side),
    row: (y: number) => slot(y, bounds.y0, bounds.y1, rows),
  };
}

// Both inverted hit testing (a point finds boxes) and regular search (a
// box finds points) assign coordinates to the same inclusive cell grid.
export function buckets<T>(bounds: Bounds, side: number, rows = side) {
  const { col, row } = cells(bounds, side, rows);
  const store = new Map<number, T[]>();
  return {
    col, row,
    add(x: number, y: number, entry: T) {
      const key = y * side + x;
      let list = store.get(key);
      if (!list) store.set(key, list = []);
      return list.push(entry);
    },
    get: (x: number, y: number) => store.get(y * side + x),
  };
}
