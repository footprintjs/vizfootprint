import type { XY } from '../../charts/mapSpace.js';

/** The centre is a fraction of the fitted plot. Zoom is relative to fit. */
export interface MapCamera {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}
export const fitCamera: MapCamera = Object.freeze({ x: 0.5, y: 0.5, zoom: 1 });

export function boundedCamera(x: number, y: number, zoom: number): MapCamera {
  if (![x, y, zoom].every(Number.isFinite)) throw RangeError('Invalid map camera');
  const k = Math.max(1, Math.min(32, zoom));
  const bound = (c: number) => Math.max(0.5 / k, Math.min(1 - 0.5 / k, c));
  return { x: bound(x), y: bound(y), zoom: k };
}

export function sameCamera(a: MapCamera, b: MapCamera) {
  return a.x === b.x && a.y === b.y && a.zoom === b.zoom;
}

/** Deltas and the optional zoom anchor are fractions of the viewport. */
export function moveCamera(c: MapCamera, dx: number, dy: number, factor = 1, [x, y]: XY = [0.5, 0.5]) {
  const k = Math.min(32, Math.max(1, c.zoom * factor));
  const change = 1 / c.zoom - 1 / k;
  return boundedCamera(c.x - dx / k + (x - 0.5) * change, c.y - dy / k + (y - 0.5) * change, k);
}
