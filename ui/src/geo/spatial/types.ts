import type { GeoGeometry } from '../../charts/VizMap.js';

/** Source coordinates, never a DOM or SVG hit box. */
export type SpatialPoint = readonly [number, number];
export type SpatialGeometry =
  | { readonly type: 'Point'; readonly coordinates: SpatialPoint }
  | { readonly type: 'LineString'; readonly coordinates: readonly SpatialPoint[] }
  | GeoGeometry;

export type SpatialShape =
  | { readonly kind: 'box' | 'viewport'; readonly bounds: readonly [number, number, number, number] }
  | { readonly kind: 'lasso'; readonly points: readonly SpatialPoint[] }
  | { readonly kind: 'radius'; readonly center: SpatialPoint; readonly radius: number; readonly unit: 'km' | 'planar' };

/** One explicit action. The executor applies this only to the named, authorized layers. */
export interface SpatialRequest {
  readonly layers: readonly string[];
  readonly coordinates: 'lonlat' | 'planar';
  readonly predicate: 'intersects' | 'contained';
  readonly shape: SpatialShape;
}

export type SpatialRefusal = { readonly ok: false; readonly reason: string };
export type SpatialMatch = { readonly ok: true; readonly matches: boolean } | SpatialRefusal;
export type SpatialFilter = {
  readonly ok: true;
  readonly request: SpatialRequest;
  readonly test: (geometry: SpatialGeometry) => SpatialMatch;
} | SpatialRefusal;
