import type { SearchBox } from './pointIndex.js';
import type { Bounds, Point } from './search/bounds.js';

// Internal search bounds and public plot boxes share one inclusive test.
// Keep the hot path free of per-point allocations.
function between(at: Point, left: number, top: number, right: number, bottom: number): boolean {
  return at.x >= left && at.x <= right && at.y >= top && at.y <= bottom;
}

export function boundsHold(box: Bounds, at: Point): boolean {
  return between(at, box.x0, box.y0, box.x1, box.y1);
}

/** Whether a rect holds a point, its edges included. */
export function rectHolds(box: SearchBox, at: Point): boolean {
  return between(at, box.left, box.top, box.right, box.bottom);
}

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
