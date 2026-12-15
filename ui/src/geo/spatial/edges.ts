import { ringsHold } from '../../charts/locate/press.js';
import type { SpatialPoint as Point } from './types.js';

export type Edge = readonly [Point, Point];
export interface Ring { readonly points: readonly Point[]; readonly edges: readonly Edge[] }

const same = (a: Point, b: Point) => a[0] === b[0] && a[1] === b[1];

export function segments(points: readonly Point[]): Edge[] {
  return points.slice(1).map((point, i) => [points[i]!, point]);
}

// A near-cancellation in the determinant should not turn a straight edge into a crossing.
function side(a: Point, b: Point, p: Point): number {
  const left = (b[0] - a[0]) * (p[1] - a[1]);
  const right = (b[1] - a[1]) * (p[0] - a[0]);
  return Math.abs(left - right) <= 8 * Number.EPSILON * (Math.abs(left) + Math.abs(right)) ? 0 : Math.sign(left - right);
}

function on([a, b]: Edge, p: Point): boolean {
  return p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0])
    && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]) && side(a, b, p) === 0;
}

function crosses([a, b]: Edge, [c, d]: Edge): boolean {
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

export function touches(a: Edge, b: Edge): boolean {
  return on(a, b[0]) || on(a, b[1]) || on(b, a[0]) || on(b, a[1]) || crosses(a, b);
}

/** Use the map's even-odd interior. Spatial filters also include the entire boundary. */
export function holds(ring: Ring, p: Point): boolean {
  return ring.edges.some(edge => on(edge, p)) || ringsHold([ring.points], { x: p[0], y: p[1] });
}

/** A simple loop, in either winding. Implicit closure is the same as repeating the first point. */
export function simpleRing(points: readonly Point[]): Ring | undefined {
  const edges = segments(points);
  const last = points[points.length - 1]!;
  if (!same(last, points[0]!)) edges.push([last, points[0]!]);
  if (edges.length < 3) return;
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i]!;
    const next = edges[(i + 1) % edges.length]!;
    // Neighbours share an endpoint but must not fold back onto each other.
    if (on(edge, next[1]) || on(next, edge[0])) return;
    for (let j = i + 2; j < edges.length; j++) {
      if (i === 0 && j === edges.length - 1) continue;
      if (touches(edge, edges[j]!)) return;
    }
  }
  return { points, edges };
}

/** Endpoints alone can miss a detour outside a concave lasso. */
export function encloses(ring: Ring, edge: Edge): boolean {
  const [a, b] = edge;
  if (!holds(ring, a) || !holds(ring, b)) return false;
  const stops = [a, b];
  for (const wall of ring.edges) {
    if (crosses(edge, wall)) return false;
    if (on(edge, wall[0])) stops.push(wall[0]);
  }
  // A path passing exactly through vertices can leave and re-enter without
  // a proper crossing. Test each resulting open interval once.
  const axis = a[0] === b[0] ? 1 : 0;
  stops.sort((p, q) => p[axis] - q[axis]);
  return segments(stops).every(([p, q]) => holds(ring, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]));
}
