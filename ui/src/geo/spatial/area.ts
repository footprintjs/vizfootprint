import { encloses, holds, touches, type Edge, type Ring } from './edges.js';
import type { SpatialPoint as Point, SpatialShape } from './types.js';

/** A simple, hole-free selection. The probe handles a selection wholly inside a region. */
export interface Area {
  readonly shape: SpatialShape;
  readonly probe: Point;
  readonly point: (p: Point) => boolean;
  readonly intersects: (edge: Edge) => boolean;
  readonly contained: (edge: Edge) => boolean;
}

export function bounded(shape: SpatialShape, ring: Ring): Area {
  const point = (p: Point) => holds(ring, p);
  return {
    shape, probe: ring.points[0]!, point,
    intersects: edge => point(edge[0]) || point(edge[1]) || ring.edges.some(wall => touches(edge, wall)),
    contained: edge => encloses(ring, edge),
  };
}

// A spherical cap for geographic points. Fold the longitude delta at the antimeridian.
export const earthKm = 6371.0088;
export function sphericalKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dx = Math.abs(a[1]) === 90 || Math.abs(b[1]) === 90 ? 0 : Math.abs(a[0] - b[0]);
  const dy = Math.abs(a[1] - b[1]);
  const h = Math.sin(dy * rad / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad)
    * Math.sin(Math.min(dx, 360 - dx) * rad / 2) ** 2;
  return 2 * earthKm * Math.asin(Math.min(1, Math.sqrt(h)));
}

function closest(p: Point, [a, b]: Edge): Point {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  const t = ((p[0] - a[0]) * (dx / length) + (p[1] - a[1]) * (dy / length)) / length;
  if (t <= 0) return a;
  if (t >= 1) return b;
  return [a[0] + t * dx, a[1] + t * dy];
}

export function circle(shape: Extract<SpatialShape, { kind: 'radius' }>): Area {
  const { center, radius, unit } = shape;
  const point = (p: Point) => (unit === 'km'
    ? sphericalKm(center, p)
    : Math.hypot(p[0] - center[0], p[1] - center[1])) <= radius;
  // The two segment operations are planar only. The reader refuses non-point
  // geographic radius queries before reading a route or polygon.
  return {
    shape, probe: center, point,
    intersects: edge => point(closest(center, edge)),
    contained: edge => point(edge[0]) && point(edge[1]),
  };
}
