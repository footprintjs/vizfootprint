import type { SearchBox } from './pointIndex.js';
import type { Point } from './search/bounds.js';

/** Whether a rect holds a point, its edges included. */
export const rectHolds = (box: SearchBox, at: Point): boolean => at.x >= box.left && at.x <= box.right && at.y >= box.top && at.y <= box.bottom;

/** Whether a circle holds a point, its edge included. */
export const circleHolds = (cx: number, cy: number, r: number, at: Point): boolean => Math.hypot(at.x - cx, at.y - cy) <= r;

/** Follow the rendered even-odd fill. A lasso intentionally includes every edge
 * in src/interaction/ring.ts, even on the opposite side of a shared border.
 * Whether rings filled by the even-odd rule hold a point: a ray from it crosses their edges an odd number of times. */
export function ringsHold(rings: readonly (readonly (readonly [number, number])[])[], at: Point): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi > at.y !== yj > at.y && at.x < ((xj - xi) * (at.y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}
