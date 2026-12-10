import type { GeoFeature } from '../VizMap.js';

/** Project whole regions. Removing a bad vertex alone would draw a new boundary. */
export function placedRegion(feature: GeoFeature): boolean {
  const geometry = feature.geometry;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.every(rings => rings.every(ring => ring.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))));
}
