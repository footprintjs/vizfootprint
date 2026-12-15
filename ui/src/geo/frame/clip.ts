import type { GeoRing } from '../../charts/VizMap.js';
import type { PlotBox, XY } from '../../charts/mapSpace.js';

/** Clip each closed outline to a window half-plane. Retain the intersections
 * even when neither original endpoint was in the window. */
function cut(ring: GeoRing, axis: 0 | 1, edge: number, sign: number): XY[] {
  const next: XY[] = [];
  let a = ring[ring.length - 1]!;
  for (const b of ring) {
    const inside = (b[axis] - edge) * sign >= 0;
    if (inside !== (a[axis] - edge) * sign >= 0) {
      const t = (edge - a[axis]) / (b[axis] - a[axis]);
      next.push(axis === 0 ? [edge, a[1] + t * (b[1] - a[1])] : [a[0] + t * (b[0] - a[0]), edge]);
    }
    if (inside) next.push(b);
    a = b;
  }
  return next;
}

function area(ring: GeoRing) {
  let a = ring[ring.length - 1]!,
    twice = 0;
  for (const b of ring) {
    twice += a[0] * b[1] - a[1] * b[0];
    a = b;
  }
  return Math.abs(twice);
}

/** A window inside a polygon's lake, or touching only an edge, has no region hit. */
export function clipPolygon(rings: readonly GeoRing[], { x, y, w, h }: PlotBox) {
  // Preserve the original winding, islands and linework on an entirely visible shape.
  if (rings.every((ring) => ring.every(([a, b]) => a >= x && a <= x + w && b >= y && b <= y + h))) return rings;
  const out: GeoRing[] = [];
  let visible = 0;
  rings.forEach((ring, index) => {
    const clipped = cut(cut(cut(cut(ring, 0, x, 1), 0, x + w, -1), 1, y, 1), 1, y + h, -1);
    const size = area(clipped);
    if (size > 0) out.push(clipped);
    visible += index === 0 ? size : -size;
  });
  return visible > 1e-7 ? out : [];
}
