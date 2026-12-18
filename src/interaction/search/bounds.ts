export type Point = { readonly x: number; readonly y: number };
export type Bounds = { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };

/** Every index supplies candidates. Only the query decides which points match. */
export interface Query {
  readonly area: Bounds;
  readonly focus?: Point;
  /** Lower bound on distance to a node. The nearest query tightens limit as points arrive. */
  readonly limit: number;
  lowerBound(bounds: Bounds): number;
  visit(index: number): void;
  /** An area query can accept a contained subtree directly, in any order. */
  take?(ids: Uint32Array, start: number, end: number): void;
}

export type Visit = (query: Query) => void;

/** A conservative prefilter. A rounded subtraction can put a point just outside
 * x ± radius even when the computed distance equals radius. Pad both operations,
 * including subnormal rounding, then check the distance itself without a tolerance. */
export function radiusBounds(x: number, y: number, radius: number): Bounds {
  const pad = 4 * (Number.EPSILON * Math.max(Math.abs(x), Math.abs(y), radius) + Number.MIN_VALUE);
  return { x0: x - radius - pad, y0: y - radius - pad, x1: x + radius + pad, y1: y + radius + pad };
}

/** Separation along the larger axis never exceeds Euclidean separation. */
export function gap(a: Bounds, b: Bounds): number {
  return Math.max(0, a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
}

export function extent(points: readonly Point[]): Bounds {
  return sliceExtent(points, 0, points.length);
}

/** Indexing an existing projection avoids copying the coordinates into a new array. */
export function sliceExtent(points: readonly Point[], start: number, end: number, ids?: Uint32Array): Bounds {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = start; i < end; i++) {
    const point = points[ids ? ids[i]! : i]!;
    x0 = Math.min(x0, point.x);
    x1 = Math.max(x1, point.x);
    y0 = Math.min(y0, point.y);
    y1 = Math.max(y1, point.y);
  }
  return { x0, y0, x1, y1 };
}
