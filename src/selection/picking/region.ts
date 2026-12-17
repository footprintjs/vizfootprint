import type { Point } from '../../interaction/search/bounds.js';
import type { PickMode, PickRegion } from './types.js';

/** Use the same path for a visible outline and the query sent to the index. */
export function pickRegion(mode: PickMode, path: readonly Point[], radius = 12): PickRegion | undefined {
  const start = path[0];
  if (!start) return;
  const end = path[path.length - 1]!;
  if (mode === 'lasso' && path.length >= 3) return { mode, vertices: path };
  if (mode === 'box' && path.length >= 2) {
    return { mode, box: { left: start.x, top: start.y, right: end.x, bottom: end.y } };
  }
  if (mode === 'radius') {
    return {
      mode,
      center: start,
      radius: path.length === 1 ? radius : Math.hypot(end.x - start.x, end.y - start.y),
    };
  }
}

export function tracePick(mode: PickMode, path: readonly Point[], point: Point): readonly Point[] {
  const last = path[path.length - 1];
  if (!last) return [point];
  if (point.x === last.x && point.y === last.y) return path;
  if (mode !== 'lasso') return [path[0]!, point];
  // Preserve the origin, bounded intermediate samples and the current endpoint.
  return path.length >= 512 ? [...path.slice(0, 511), point] : [...path, point];
}
