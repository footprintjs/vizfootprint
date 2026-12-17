import { units } from '../ring.js';
import type { Point } from '../search/bounds.js';

/** Compare squared distances without division. For a projection inside the
 * segment, distance squared is the squared cross product over length squared. */
function atBoundary(p: Point, a: Point, b: Point, radius: number): boolean {
  const ax = units(a.x), ay = units(a.y);
  const x = units(p.x) - ax, y = units(p.y) - ay;
  const u = units(b.x) - ax, v = units(b.y) - ay;
  const dot = x * u + y * v, length = u * u + v * v;
  const r = units(radius);
  if (dot <= 0n) return x * x + y * y <= r * r;
  if (dot >= length) return (x-u) ** 2n + (y-v) ** 2n <= r * r;
  return (x*v - y*u) ** 2n <= r * r * length;
}

/** Stroke with round caps. Recheck borderline distances in exact units so a
 * hairline, a repeated vertex, or a subnormal radius has the same closed edge. */
export function onSegment(p: Point, a: Point, b: Point, radius: number): boolean {
  const u = b.x - a.x, v = b.y - a.y;
  const x = p.x - a.x, y = p.y - a.y;
  const length = Math.hypot(u, v);
  const scale = Math.max(length, Math.abs(x), Math.abs(y), radius);
  const error = 32 * (Number.EPSILON * scale + Number.MIN_VALUE);
  if (length > error) {
    const dx = u / length, dy = v / length;
    const at = Math.max(0, Math.min(length, x * dx + y * dy));
    const distance = Math.hypot(x - at * dx, y - at * dy);
    if (Math.abs(distance - radius) > error) return distance < radius;
  }
  return atBoundary(p, a, b, radius);
}
