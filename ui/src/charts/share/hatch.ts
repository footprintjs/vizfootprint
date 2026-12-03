/**
 * THE SIGN OF "NOT KNOWN": a hatch, diagonal lines over the whole area of a
 * mark. It is a FILL sign on purpose. A mark's OUTLINE already says the
 * reader's own gesture (selected, excluded, brushed, the focus ring), so a
 * sign in the outline is covered the moment the reader touches the mark.
 *
 * ONE LATTICE FOR THE WHOLE CHART, not one per mark. Every line rises to the
 * right at 60° and lies on `x + y / √3 = k × HATCH_GAP` (k a whole number) in
 * the chart's own coordinates; a mark shows the part of that lattice inside
 * its box, so neighbouring marks read as one texture.
 *
 * WHY 60° AND NOT 45°. A line at 45° steps one pixel right for one pixel up,
 * so it meets the pixel grid the same way along its whole length: where the
 * chart stands on the page decides how every pixel of the line is drawn. A
 * chart half a pixel down had a faint hatch, and a chart drawn a little off
 * its own size (0.998 of it) had marks of two strengths. A line at 60° meets
 * the grid a different way in every row, so each line is an average over all
 * the ways, and no place on the page or scale near 1 makes a line, a mark or
 * a chart faint. Measured in Chromium (the numbers are in `README.md`); 30°
 * and the slopes 1:2, 2:1 and 1:3 were measured beside it and are less even
 * on tall narrow marks.
 *
 * The lines are computed and written as one path, each one cut to the box by
 * arithmetic. No `<pattern>`, no `<clipPath>`: those need an id, and no chart
 * draws one (two charts on one page would have to agree on it).
 */

/** How far apart the lines are, measured along a horizontal (8.66 along a vertical, 4.33 between neighbours across them). */
export const HATCH_GAP = 5;
/** How steep a line is: tan 60°, up for one to the right. */
export const HATCH_SLOPE = Math.sqrt(3);
/** The lines stay this far inside a box that has room, clear of its outline and of a rounded corner. */
const INSET = 1;
/** A line with less than this of its run inside a box only touches a corner, and is not drawn. */
const CORNER = 0.02;

const tidy = (v: number): number => Math.round(v * 100) / 100;

/**
 * The path of the hatch over a box (`y` is its top), in the chart's own
 * coordinates: the lines of the chart's one lattice that cross the box, each
 * from where it enters (the bottom edge, or the left) to where it leaves (the
 * top, or the right). The lines keep `INSET` from an edge of a box more than
 * four wide, or tall, in that direction. Written to two decimals.
 *
 * A SMALL box is not sure of a lattice line worth seeing: the lattice may
 * miss it or only clip a corner. Small is counted inside the inset: width
 * plus height / √3 under two gaps. It carries ONE line of its own instead,
 * through its middle. In a box that is not small some lattice line is at
 * least half a gap from both corners it runs between.
 *
 * A box at least 0.02 wide and tall therefore carries at least one line, and
 * every line it carries has a length. Below that the two decimals may leave
 * only points, which draw nothing; such a mark is a fiftieth of a pixel.
 * Empty for a box with no area to draw on.
 */
export function hatchPath(x: number, y: number, width: number, height: number): string {
  if (!(width > 0) || !(height > 0) || ![x, y, width, height].every(Number.isFinite)) return '';
  const [ix, iy] = [width > 4 * INSET ? INSET : 0, height > 4 * INSET ? INSET : 0];
  const [left, top, right, bottom] = [x + ix, y + iy, x + width - ix, y + height - iy];
  // a line is every point with one value of x + y / √3; the box holds the values between its top-left corner's and its bottom-right corner's
  const [low, high] = [left + top / HATCH_SLOPE, right + bottom / HATCH_SLOPE];
  const lines: number[] = [];
  if (high - low < 2 * HATCH_GAP) {
    lines.push((low + high) / 2);
  } else {
    for (let s = Math.ceil((low + CORNER) / HATCH_GAP) * HATCH_GAP; s <= high - CORNER; s += HATCH_GAP) lines.push(s);
  }
  return lines
    .map((s) => {
      const [atBottom, atTop] = [s - bottom / HATCH_SLOPE, s - top / HATCH_SLOPE]; // the x of the line on the box's bottom edge and on its top
      const from = atBottom >= left ? [atBottom, bottom] : [left, (s - left) * HATCH_SLOPE]; // it enters through the bottom edge, or through the left
      const to = atTop <= right ? [atTop, top] : [right, (s - right) * HATCH_SLOPE]; // and leaves through the top, or through the right
      return `M${tidy(from[0]!)},${tidy(from[1]!)}L${tidy(to[0]!)},${tidy(to[1]!)}`;
    })
    .join('');
}
