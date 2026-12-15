import { contentNameFold } from 'vizfootprint/def';
import type { GeoFeatureCollection } from '../../charts/VizMap.js';
import { extent, plotOf, polygons, type Project, type XY, type MapSpace } from '../../charts/mapSpace.js';
import { boundedCamera, fitCamera, type MapCamera } from './camera.js';
import { clipPolygon } from './clip.js';
import { checkPath, projectionFor, type Projection } from './projection.js';

export interface GeoFrameOptions {
  readonly geo: GeoFeatureCollection;
  readonly coordinates?: 'lonlat' | 'planar';
  readonly projection?: Projection;
  readonly nameProperty?: string;
}

export interface GeoFrame extends MapSpace {
  readonly invert?: Project;
  readonly axisAligned: boolean;
  readonly camera: MapCamera;
  readonly fit: (regions: readonly string[]) => MapCamera | undefined;
}

/** Prepare the static boundary once. Resizing and panning reuse the plane. */
export function prepareGeoFrame({
  geo,
  coordinates = 'lonlat',
  projection,
  nameProperty = 'name',
}: GeoFrameOptions) {
  const { top, bottom } = extent(geo, (p) => p);
  const transform = projectionFor(coordinates, projection, (top + bottom) / 2);
  const digest = contentNameFold('revision');
  digest.text(JSON.stringify([coordinates, transform.id]));
  const boxes = geo.features.map((f, i) => {
    const name = String(f.properties?.[nameProperty] ?? 'region ' + (i + 1));
    digest.text(JSON.stringify([name, f.geometry.type, polygons(f).map((poly) => poly.length)]));
    for (const polygon of polygons(f))
      for (const ring of polygon) {
        checkPath(ring, coordinates);
        digest.text(JSON.stringify(ring));
      }
    return { name, ...extent({ type: 'FeatureCollection', features: [f] }, transform.project) };
  });
  const regionNames = new Set<string>();
  const ambiguous = new Set<string>();
  for (const { name } of boxes) {
    if (regionNames.has(name)) ambiguous.add(name);
    regionNames.add(name);
  }
  const bounds = extent(geo, transform.project);
  const w = bounds.right - bounds.left,
    h = bounds.bottom - bounds.top;
  if (![w, h].every(Number.isFinite) || w <= 0 || h <= 0)
    throw RangeError('Map needs finite projected bounds with area');
  const revision = digest.name();

  function frame(width: number, height: number, camera: MapCamera = fitCamera): GeoFrame {
    const plot = plotOf(width, height);
    if (!(plot.w > 0 && plot.h > 0 && Number.isFinite(width + height))) throw RangeError('Map plot has no room');
    const { x, y, zoom } = boundedCamera(camera.x, camera.y, camera.zoom);
    const scale = Math.min(plot.w / w, plot.h / h);
    const centreX = bounds.left + w / 2,
      centreY = bounds.top + h / 2;
    const originX = plot.x + plot.w * (0.5 + zoom * (0.5 - x));
    const originY = plot.y + plot.h * (0.5 + zoom * (0.5 - y));
    const invert = transform.invert;
    return {
      projection: transform.id,
      axisAligned: transform.axisAligned === true,
      camera: { x, y, zoom },
      zoom,
      stamp: JSON.stringify([revision, width, height, x, y, zoom]),
      project(point) {
        const [px, py] = transform.project(point);
        return [originX + (px - centreX) * scale * zoom, originY + (py - centreY) * scale * zoom];
      },
      invert:
        invert &&
        (([px, py]: XY) =>
          invert([(px - originX) / scale / zoom + centreX, (py - originY) / scale / zoom + centreY])),
      clip: (rings) => clipPolygon(rings, plot),
      fit(regions) {
        const names = new Set(regions);
        if (!names.size || regions.some((name) => ambiguous.has(name))) return;
        let left = Infinity,
          right = -Infinity,
          top = Infinity,
          bottom = -Infinity;
        for (const box of boxes) {
          if (!names.has(box.name)) continue;
          names.delete(box.name);
          left = Math.min(left, box.left);
          right = Math.max(right, box.right);
          top = Math.min(top, box.top);
          bottom = Math.max(bottom, box.bottom);
        }
        if (names.size || left >= right || top >= bottom) return;
        return boundedCamera(
          0.5 + (((left + right) / 2 - centreX) * scale) / plot.w,
          0.5 + (((top + bottom) / 2 - centreY) * scale) / plot.h,
          (0.9 * Math.min(plot.w / (right - left), plot.h / (bottom - top))) / scale,
        );
      },
    };
  }
  return { revision, frame };
}
