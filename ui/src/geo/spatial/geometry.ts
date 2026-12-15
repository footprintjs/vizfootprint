import type { Area } from './area.js';
import { path, valid, type Space } from './coordinates.js';
import { holds, segments, simpleRing, touches, type Ring } from './edges.js';
import type { SpatialGeometry, SpatialMatch, SpatialPoint, SpatialRequest } from './types.js';

const maxPoints = 512;
const rejected = Object.freeze({ ok: false, reason: 'Invalid, unsplit or oversized geometry' });
const match = (matches: boolean): SpatialMatch => ({ ok: true, matches });

/** The first ring is the exterior. Each hole lies strictly inside it and outside the other holes. */
function polygon(space: Space, input: readonly (readonly SpatialPoint[])[], budget: { left: number }): Ring[] | undefined {
  if (!Array.isArray(input) || !input.length || input.length > budget.left) return;
  const rings: Ring[] = [];
  for (const points of input) {
    if (!path(space, points, budget.left)) return;
    budget.left -= points.length;
    const ring = simpleRing(points);
    if (!ring) return;
    for (const old of rings) {
      if (old.edges.some(a => ring.edges.some(b => touches(a, b)))) return;
      const shell = old === rings[0];
      if (holds(old, points[0]!) !== shell || (!shell && holds(ring, old.points[0]!))) return;
    }
    rings.push(ring);
  }
  return rings;
}

function regionMatch(area: Area, rings: Ring[], contained: boolean): boolean {
  const shell = rings[0]!;
  // A simple lasso has no holes of its own. If it contains the full exterior
  // boundary, it also contains all the filled parts inside that boundary.
  if (contained) return shell.edges.every(area.contained);
  if (rings.some(ring => ring.edges.some(area.intersects))) return true;
  return holds(shell, area.probe) && !rings.slice(1).some(hole => holds(hole, area.probe));
}

export function evaluate(request: SpatialRequest, area: Area, geometry: SpatialGeometry): SpatialMatch {
  const { coordinates: space, shape, predicate } = request;
  if (geometry?.type === 'Point') {
    return valid(space, geometry.coordinates) ? match(area.point(geometry.coordinates)) : rejected;
  }
  if (shape.kind === 'radius' && shape.unit === 'km') {
    return { ok: false, reason: 'Geographic radius requires point coordinates' };
  }
  const contained = predicate === 'contained';
  if (geometry?.type === 'LineString') {
    if (!path(space, geometry.coordinates, maxPoints)) return rejected;
    const edges = segments(geometry.coordinates);
    return match(contained ? edges.every(area.contained) : edges.some(area.intersects));
  }
  const parts = geometry?.type === 'Polygon' ? [geometry.coordinates]
    : geometry?.type === 'MultiPolygon' ? geometry.coordinates : undefined;
  if (!Array.isArray(parts) || !parts.length || parts.length > maxPoints) return rejected;
  // Even after a match, check the remaining islands. A corrupt tail invalidates the whole feature.
  const budget = { left: maxPoints };
  let matched = 0;
  for (const part of parts) {
    const rings = polygon(space, part, budget);
    if (!rings) return rejected;
    if (regionMatch(area, rings, contained)) matched++;
  }
  return match(contained ? matched === parts.length : matched > 0);
}
