import type { GeoFeature, GeoFeatureCollection, GeoRing } from './VizMap.js';
import { contentNameFold } from 'vizfootprint/def';

export const PAD = { l: 12, r: 12, t: 12, b: 40 };
export type XY = readonly [number, number];
export type Project = (point: XY) => XY;
export interface MapSpace {
  readonly project: Project;
  readonly clip: (rings: readonly GeoRing[]) => readonly GeoRing[];
  readonly projection: string;
  readonly zoom: number;
  readonly stamp: string;
}
export const plotOf = (width: number, height: number) => ({
  x: PAD.l,
  y: PAD.t,
  w: width - PAD.l - PAD.r,
  h: height - PAD.t - PAD.b,
});
export type PlotBox = ReturnType<typeof plotOf>;

export const polygons = (f: GeoFeature) =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;

/** Extents after mapping into a common plane. Include islands and holes. */
export function extent(geo: GeoFeatureCollection, map: Project) {
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  for (const f of geo.features)
    for (const polygon of polygons(f))
      for (const ring of polygon) {
        for (const p of ring) {
          const [x, y] = map(p);
          left = Math.min(x, left);
          right = Math.max(x, right);
          top = Math.min(y, top);
          bottom = Math.max(y, bottom);
        }
      }
  return { left, top, right, bottom };
}

/** Shared region path and hit geometry. Round exactly once in SVG units. */
export function ringPicture(feature: GeoFeature, project: Project, space?: MapSpace) {
  const rings = polygons(feature).flatMap((polygon) => {
    const drawn = polygon.map((ring) =>
      ring.map((p) => {
        const [x, y] = project(p);
        return [Math.round(x * 100) / 100, Math.round(y * 100) / 100] as const;
      }),
    );
    return space ? space.clip(drawn) : drawn;
  });
  const d = rings
    .filter((r) => r.length)
    .map((ring) => `M${ring.map((p) => p.join(',')).join(' L')} Z`)
    .join(' ');
  return { rings, d };
}

/** A render identity is independent of a source version. No coordinate list enters a description. */
export function mapStamp(items: readonly { name: string; d: string }[], space?: MapSpace) {
  const fold = contentNameFold('revision');
  fold.text(space?.stamp ?? 'fit');
  for (const item of items) fold.text(JSON.stringify([item.name, item.d]));
  return fold.name();
}
