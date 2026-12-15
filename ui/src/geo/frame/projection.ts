import type { Project, XY } from '../../charts/mapSpace.js';
import type { GeoRing } from '../../charts/VizMap.js';
import { valid } from '../spatial/coordinates.js';

export interface GeoProjection {
  /** Change this identifier if the projection parameters change. */
  readonly id: string;
  /** Project into a Cartesian plane with y increasing downwards. */
  readonly project: Project;
  /** Omit when an unambiguous geographic inverse is unavailable. */
  readonly invert?: Project;
  /** Only axis-aligned projections can support geographic box filters. */
  readonly axisAligned?: boolean;
}
export type Projection = 'regional' | 'mercator' | 'equal-area' | GeoProjection;
const radians = Math.PI / 180;
const identity = (p: XY) => p;
const planar: GeoProjection = { id: 'planar', project: identity, invert: identity, axisAligned: true };
const mercator: GeoProjection = {
  id: 'mercator',
  axisAligned: true,
  project: ([x, y]) => {
    if (Math.abs(y) >= 90) throw RangeError('Mercator cannot show the poles');
    return [x * radians, -Math.asinh(Math.tan(y * radians))];
  },
  invert: ([x, y]) => [x / radians, Math.atan(Math.sinh(-y)) / radians],
};
const equalArea: GeoProjection = {
  id: 'equal-area',
  axisAligned: true,
  project: ([x, y]) => [x * radians, -Math.sin(y * radians)],
  invert: ([x, y]) => [x / radians, Math.asin(-y) / radians],
};

export function projectionFor(
  space: 'lonlat' | 'planar',
  spec: Projection | undefined,
  latitude: number,
): GeoProjection {
  if (space === 'planar') {
    if (spec !== undefined) throw RangeError('Planar input has already been projected');
    return planar;
  }
  if (spec === 'mercator') return mercator;
  if (spec === 'equal-area') return equalArea;
  if (spec !== undefined && spec !== 'regional') {
    if (
      typeof spec.id !== 'string' ||
      !spec.id.trim() ||
      spec.id.length > 128 ||
      typeof spec.project !== 'function' ||
      (spec.invert !== undefined && typeof spec.invert !== 'function')
    )
      throw RangeError('Invalid projection adapter');
    return {
      ...spec,
      id: spec.id,
      axisAligned: spec.axisAligned,
      project: (p) => spec.project(p),
      invert: spec.invert?.bind(spec),
    };
  }
  const scale = Math.cos(latitude * radians);
  return {
    id: 'regional',
    axisAligned: true,
    project: ([x, y]) => [x * scale, -y],
    invert: ([x, y]) => [x / scale, -y],
  };
}

export function checkPath(ring: GeoRing, space: 'lonlat' | 'planar') {
  let previous = ring[ring.length - 1];
  for (const p of ring) {
    if (!valid(space, p)) throw RangeError('Invalid map position');
    if (space === 'lonlat' && Math.abs(p[0] - previous![0]) > 180)
      throw RangeError('Split the boundary at the antimeridian');
    previous = p;
  }
}
