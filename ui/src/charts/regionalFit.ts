import type { GeoFeatureCollection } from './VizMap.js';
import { extent, type PlotBox, type Project } from './mapSpace.js';

/** The original chart fit, north up for lon/lat and y down for host-projected data. */
export function regionalFit(geo: GeoFeatureCollection, plot: PlotBox, planar: boolean): Project {
  const { left, top, right, bottom } = extent(geo, identity);
  if (!Number.isFinite(left)) return identity;
  const kx = planar ? 1 : Math.cos(((top + bottom) * Math.PI) / 360);
  const spanX = (right - left) * kx || 1;
  const spanY = bottom - top || 1;
  const scale = Math.min(plot.w / spanX, plot.h / spanY);
  const offX = plot.x + (plot.w - spanX * scale) / 2;
  const offY = plot.y + (plot.h - spanY * scale) / 2;
  return ([x, y]) => [offX + (x - left) * kx * scale, offY + (planar ? y - top : bottom - y) * scale];
}
const identity: Project = (point) => point;
