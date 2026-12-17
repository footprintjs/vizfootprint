import type { Point } from './search/index.js';

/** Every finite double is a multiple of 2^-1074. Only use this exact representation
 * when a near-collinear edge cannot be classified by floating-point products. */
export function units(value: number): bigint {
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, Math.abs(value));
  const bits = view.getBigUint64(0);
  const exponent = bits >> 52n;
  const fraction = bits & ((1n << 52n) - 1n);
  const magnitude = exponent === 0n ? fraction : ((1n << 52n) | fraction) << (exponent - 1n);
  return value < 0 ? -magnitude : magnitude;
}

function side(p: Point, a: Point, b: Point): number {
  const left = (p.x - a.x) * (b.y - a.y);
  const right = (p.y - a.y) * (b.x - a.x);
  const area = left - right;
  const tolerance = (Math.abs(left) + Math.abs(right)) * 4 * Number.EPSILON + 4 * Number.MIN_VALUE;
  if (Math.abs(area) > tolerance) return area;
  const ax = units(a.x), ay = units(a.y);
  const exact = (units(p.x) - ax) * (units(b.y) - ay) - (units(p.y) - ay) * (units(b.x) - ax);
  return Number(exact);
}

/** Even-odd fill on projected coordinates. Both ends and the closing edge count. */
export function ringPosition(p: Point, vertices: readonly Point[]): 'inside' | 'edge' | 'outside' {
  let inside = false;
  let a = vertices[vertices.length - 1]!;
  for (const b of vertices) {
    if (p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y)) {
      const horizontal = a.y === b.y;
      const direction = horizontal ? 0 : side(p, a, b);
      if (direction === 0 && p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x)) return 'edge';
      if ((a.y > p.y) !== (b.y > p.y) && (direction < 0) === (b.y > a.y)) inside = !inside;
    }
    a = b;
  }
  return inside ? 'inside' : 'outside';
}

// A lasso includes every boundary. For the renderer’s even-odd fill see ringsHold in contains.ts.
export function inRing(p: Point, vertices: readonly Point[]): boolean {
  return ringPosition(p, vertices) !== 'outside';
}
