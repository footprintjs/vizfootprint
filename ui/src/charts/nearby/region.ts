import type { Point } from 'vizfootprint/interaction';
import type { NearbyPlot, PickMode, PickRegion } from './types.js';

export function region(mode: PickMode, path: readonly Point[], radius = 12): PickRegion | undefined {
  const start = path[0]!;
  const end = path[path.length - 1]!;
  if (mode === 'lasso') return path.length < 3 ? undefined : { mode, vertices: path };
  if (mode === 'box')
    return path.length < 2
      ? undefined
      : {
          mode,
          box: { left: start.x, top: start.y, right: end.x, bottom: end.y },
        };
  if (mode === 'radius')
    return {
      mode,
      center: start,
      radius: path.length === 1 ? radius : Math.hypot(end.x - start.x, end.y - start.y),
    };
}

export function contains(point: Point, plot: NearbyPlot) {
  return point.x >= plot.left && point.x <= plot.right && point.y >= plot.top && point.y <= plot.bottom;
}

export function trace(mode: PickMode, path: readonly Point[], point: Point) {
  const last = path[path.length - 1]!;
  if (point.x === last.x && point.y === last.y) return path;
  if (mode !== 'lasso') return [path[0]!, point];
  // Bound the gesture and draw exactly the vertices we will query.
  return path.length === 512 ? [...path.slice(0, 511), point] : [...path, point];
}

type Preview = { readonly path: readonly Point[]; readonly message: string };
/** Draft pointer moves update the outline alone. They never change session or description state. */
export function createPreview() {
  const listeners = new Set<() => void>();
  let current: Preview = { path: [], message: '' };
  return {
    read: () => current,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    show(path: readonly Point[] = [], message = '') {
      current = { path, message };
      for (const notify of listeners) notify();
    },
  };
}
