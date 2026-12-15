import { bounded, circle, earthKm, type Area } from './area.js';
import { maxLasso, path, planarLimit, valid, type Space } from './coordinates.js';
import { simpleRing } from './edges.js';
import { evaluate } from './geometry.js';
import type { SpatialFilter, SpatialPoint as Point, SpatialRequest, SpatialShape } from './types.js';

const copy = (p: Point): Point => Object.freeze([p[0], p[1]] as const);

function selection(space: Space, shape: SpatialShape): Area | undefined {
  if (shape?.kind === 'radius') {
    const { radius, center, unit } = shape;
    const km = space === 'lonlat';
    if (unit !== (km ? 'km' : 'planar') || !valid(space, center) || !Number.isFinite(radius)
      || radius <= 0 || radius > (km ? Math.PI * earthKm : planarLimit)) return;
    return circle(Object.freeze({ kind: 'radius', center: copy(center), radius, unit }));
  }
  if (shape?.kind === 'lasso') {
    if (!path(space, shape.points, maxLasso)) return;
    const points = Object.freeze(shape.points.map(copy));
    const ring = simpleRing(points);
    return ring && bounded(Object.freeze({ kind: 'lasso', points }), ring);
  }
  if (shape?.kind !== 'box' && shape?.kind !== 'viewport') return;
  if (!Array.isArray(shape.bounds) || shape.bounds.length !== 4) return;
  const [x, y, x1, y1] = shape.bounds;
  if (!valid(space, [x, y]) || !valid(space, [x1, y1]) || x >= x1 || y >= y1) return;
  if (space === 'lonlat' && x1 - x > 180) return;
  const bounds = Object.freeze([x, y, x1, y1] as const);
  const ring = simpleRing([[x, y], [x1, y], [x1, y1], [x, y1]])!;
  return bounded(Object.freeze({ kind: shape.kind, bounds }), ring);
}

/** Validate and snapshot one explicit selection before a host queries its authorized layers. */
export function compileSpatialFilter(input: SpatialRequest): SpatialFilter {
  const layers = input?.layers;
  if (!Array.isArray(layers) || !layers.length || layers.length > 32) {
    return { ok: false, reason: 'Choose one to 32 target layers' };
  }
  const names = new Set<string>();
  for (const layer of layers) {
    if (typeof layer !== 'string' || !layer || layer.length > 128 || layer.trim() !== layer || names.has(layer)) {
      return { ok: false, reason: 'Use distinct layer IDs of up to 128 characters' };
    }
    names.add(layer);
  }
  const { coordinates, predicate } = input;
  if (coordinates !== 'lonlat' && coordinates !== 'planar') return { ok: false, reason: 'Unknown spatial coordinates' };
  if (predicate !== 'intersects' && predicate !== 'contained') return { ok: false, reason: 'Unknown spatial predicate' };
  const area = selection(coordinates, input.shape);
  if (!area) return { ok: false, reason: 'Invalid, unsplit or unsupported filter shape' };
  const request = Object.freeze({ layers: Object.freeze([...names]), predicate, coordinates, shape: area.shape });
  return { ok: true, request, test: geometry => evaluate(request, area, geometry) };
}
