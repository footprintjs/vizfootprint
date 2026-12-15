import type { SpatialPoint as Point, SpatialRequest } from './types.js';

export type Space = SpatialRequest['coordinates'];
export const maxLasso = 128;
export const planarLimit = 1_000_000_000;

export function valid(space: Space, p: Point): boolean {
  if (!Array.isArray(p) || p.length !== 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return false;
  const lonlat = space === 'lonlat';
  return Math.abs(p[0]) <= (lonlat ? 180 : planarLimit) && Math.abs(p[1]) <= (lonlat ? 90 : planarLimit);
}

/** One regional path in source order. Never repair an invalid row by skipping its bad vertex. */
export function path(space: Space, points: readonly Point[], limit: number): boolean {
  if (!Array.isArray(points) || points.length < 2 || points.length > limit) return false;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!, prior = points[i - 1];
    if (!valid(space, p) || (prior && prior[0] === p[0] && prior[1] === p[1])) return false;
    min = Math.min(min, p[0]);
    max = Math.max(max, p[0]);
  }
  return space === 'planar' || max - min <= 180;
}
