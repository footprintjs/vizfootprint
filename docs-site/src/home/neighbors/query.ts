import type { Point, PointIndex, PointSearchStrategy } from 'vizfootprint/interaction';
import { outline, type Region } from './region.ts';

export const strategies: Record<PointSearchStrategy, string> = {
  auto: 'Auto', scan: 'Scan', grid: 'Grid', 'kd-tree': 'KD-tree',
};
export type Pick = { pin: number; k: number } | Region;

export function read(index: PointIndex, points: readonly Point[], pick: Pick) {
  if ('pin' in pick) return index.nearest(points[pick.pin]!, { k: pick.k, exclude: pick.pin });
  const shape = outline(pick);
  if ('box' in shape) return index.box(shape.box);
  if ('lasso' in shape) return index.lasso(shape.lasso);
  return index.radius(shape.center, shape.radius);
}

export interface Comparison {
  points: readonly Point[];
  pick: Pick;
  expected: readonly number[];
}
