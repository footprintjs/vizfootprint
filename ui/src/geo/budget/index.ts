import { polygons } from '../../charts/mapSpace.js';
import type { GeoFeatureCollection } from '../../charts/VizMap.js';

/** Limits on source geometry before projection or clipping. Zero disables that allowance. */
export interface BoundaryBudget {
  readonly maxFeatures?: number;
  readonly maxVertices?: number;
}

export const DEFAULT_BOUNDARY_BUDGET = Object.freeze({ maxFeatures: 4096, maxVertices: 65_000 });

export interface BoundaryOverflow {
  readonly limit: 'features' | 'vertices';
  readonly max: number;
  /** A lower bound. The first over-budget ring ends the scan. */
  readonly atLeast: number;
}

export type BoundaryRoute =
  | { readonly kind: 'svg' }
  | { readonly kind: 'host' | 'refuse'; readonly overflow: BoundaryOverflow };

function checkLimit(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw RangeError('Boundary limits must be nonnegative safe integers');
}

/** Choose once per immutable geometry and budget. Camera changes, data and selections are independent. */
export function boundaryRoute(
  geo: GeoFeatureCollection, budget: BoundaryBudget = {}, hostAvailable = false,
): BoundaryRoute {
  const { maxFeatures = DEFAULT_BOUNDARY_BUDGET.maxFeatures, maxVertices = DEFAULT_BOUNDARY_BUDGET.maxVertices } = budget;
  checkLimit(maxFeatures);
  checkLimit(maxVertices);
  const overflow = (limit: BoundaryOverflow['limit'], max: number, atLeast: number): BoundaryRoute =>
    ({ kind: hostAvailable ? 'host' : 'refuse', overflow: { limit, max, atLeast } });

  const { features } = geo;
  if (features.length > maxFeatures) return overflow('features', maxFeatures, features.length);
  let vertices = 0;
  for (const feature of features) {
    for (const polygon of polygons(feature)) {
      // Otherwise empty parts could cost unlimited work without consuming a single vertex.
      if (!polygon.length) throw RangeError('A boundary polygon needs a ring');
      for (const ring of polygon) {
        if (!ring.length) throw RangeError('A boundary ring needs positions');
        vertices += ring.length;
        if (vertices > maxVertices) return overflow('vertices', maxVertices, vertices);
      }
    }
  }
  return { kind: 'svg' };
}
