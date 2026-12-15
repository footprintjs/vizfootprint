import type { XY } from '../../charts/mapSpace.js';
import { moveCamera, type MapCamera } from '../frame/camera.js';

function pose(points: Map<number, XY>) {
  const [a, b] = [...points.values()];
  if (!b) return { centre: a!, span: 0 };
  const [x, y] = a!;
  const centre: XY = [(x + b[0]) / 2, (y + b[1]) / 2];
  return { centre, span: Math.hypot(b[0] - x, b[1] - y) };
}

/** One drag or pinch. All positions are in CSS pixels relative to the plot. */
export function startGesture(width: number, height: number, initial: MapCamera) {
  const points = new Map<number, XY>();
  let origin: ReturnType<typeof pose>,
    from = initial,
    camera = initial,
    moving = false;
  return {
    start(id: number, point: XY) {
      if (points.size >= 2) return;
      points.set(id, point);
      from = camera;
      origin = pose(points);
    },
    move(id: number, point: XY) {
      if (!points.has(id)) return;
      points.set(id, point);
      const { centre, span } = pose(points);
      const dx = centre[0] - origin.centre[0],
        dy = centre[1] - origin.centre[1];
      if (!moving && Math.hypot(dx, dy, span - origin.span) < 4) return;
      moving = true;
      const ratio = origin.span ? span / origin.span : 1;
      camera = moveCamera(from, dx / width, dy / height, ratio, [
        origin.centre[0] / width,
        origin.centre[1] / height,
      ]);
      return camera;
    },
    finish(id: number) {
      if (!points.delete(id)) return;
      if (!points.size) return { moving, camera };
      from = camera;
      origin = pose(points);
      return;
    },
  };
}
