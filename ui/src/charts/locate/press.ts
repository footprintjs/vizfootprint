/**
 * WHERE A PRESS LANDS — pure. A host presses the middle of the box a chart
 * answers, so a mark's box is a place only where a press there acts on that
 * mark. Two rules, one owner:
 *
 * - INSIDE THE PLOT (`insidePlot`): a press outside the plot acts on nothing
 *   the chart draws now. A mark drawn there (past a frame's domain, under a
 *   margin, off the drawing) is `outside-domain`. A mark drawn 1 px inside its
 *   slot and at least 1 px wide reaches at most `EDGE_REACH` px past the plot
 *   (a histogram's last bin narrower than 2 px), so the plot is widened by that.
 * - ON TOP (`topmostAt`): where a chart's marks can overlap, the press lands on
 *   the last one drawn that holds the point (SVG paints, and hit-tests, in
 *   document order). A mark another covers at its middle is `not-answered`.
 *
 * The hit tests are the shapes the charts draw: a rect, a circle, and rings
 * filled by the even-odd rule (the ray crossing D3's `polygonContains` uses).
 */
import { rectHolds, circleHolds, ringsHold } from 'vizfootprint/interaction';
import type { SvgBox } from './answer.js';

/** A point in the chart's SVG user units. */
export interface SvgPoint {
  readonly x: number;
  readonly y: number;
}

/** How far past the plot a mark drawn 1 px inside its slot, and at least 1 px wide, may reach. */
export const EDGE_REACH = 2;

/** The middle of a box: where a host presses. */
export const middleOf = (box: SvgBox): SvgPoint => ({ x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 });

/** Whether a press at this point lands inside the plot. */
export const insidePlot = (plot: SvgBox, at: SvgPoint): boolean =>
  at.x >= plot.left - EDGE_REACH && at.x <= plot.right + EDGE_REACH && at.y >= plot.top - EDGE_REACH && at.y <= plot.bottom + EDGE_REACH;

/** The index of the last drawn mark that holds the point, or -1 when none does. A loop, never a spread: a chart may draw any number of marks. */
export function topmostAt<M>(marks: readonly M[], at: SvgPoint, holds: (mark: M, at: SvgPoint) => boolean): number {
  for (let i = marks.length - 1; i >= 0; i--) if (holds(marks[i]!, at)) return i;
  return -1;
}

export { rectHolds, circleHolds, ringsHold };

/** The box round a list of points, by a loop (a region may hold any number of points); `undefined` for none. */
export function boundsOf(points: Iterable<readonly [number, number]>): SvgBox | undefined {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const [x, y] of points) {
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  return left === Infinity ? undefined : { left, right, top, bottom };
}
