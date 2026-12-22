import type { Point } from 'vizfootprint/interaction';
import { pickRegion, type PickMode } from 'vizfootprint/selection';

const TURN = Array.from({ length: 48 }, (_, i) => (i / 48) * 2 * Math.PI);

/** The corners of the area a drag has drawn so far, by the rule that decides what is in it. So any tool draws it as one closed line. */
export function outlineOf(mode: PickMode, path: readonly Point[]): readonly Point[] {
  const region = pickRegion(mode, path);
  if (region?.mode === 'box') {
    const { left, top, right, bottom } = region.box;
    return [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
  }
  if (region?.mode === 'radius') {
    const { center, radius } = region;
    return TURN.map((angle) => ({ x: center.x + radius * Math.cos(angle), y: center.y + radius * Math.sin(angle) }));
  }
  return path; // a lasso, or an area that has only begun
}
