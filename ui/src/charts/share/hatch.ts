/**
 * THE SIGN OF "NOT KNOWN": a hatch, diagonal lines over the whole area of a
 * mark. It is a FILL sign on purpose. A mark's OUTLINE already says the
 * reader's own gesture (selected, excluded, brushed, the focus ring), so a
 * sign in the outline is covered the moment the reader touches the mark.
 *
 * ONE LATTICE FOR THE WHOLE CHART, not one per mark. Every line lies on
 * `x + y = k × HATCH_GAP` (k a whole number) in the chart's own coordinates,
 * and a mark shows the part of that lattice inside its box. Where the chart is
 * drawn one unit to one pixel, every line then meets the pixel grid the same
 * way, so two marks in the same state carry a hatch of the same strength, and
 * neighbouring marks read as one texture. (Placed from each box's own middle,
 * as it first was, some marks' lines ran through pixel centres and others
 * between them: two strengths for one state.)
 *
 * The lines are computed and written as one path, each one cut to the box by
 * arithmetic. No `<pattern>`, no `<clipPath>`: those need an id, and no chart
 * of this library draws one (two charts on one page would have to agree on
 * it).
 */

/** How far apart the lines are, along either axis (4.24px between neighbours, measured across them). A whole number, so every line has the same place on the pixel grid. */
export const HATCH_GAP = 6;
/** The lines stay this far inside a box that has room, clear of its outline and of a rounded corner. */
const INSET = 1;
/** A line with less than this of its run inside a box is a point at the two decimals the path is written in: it only touches a corner, and is not drawn. */
const CORNER = 0.02;

const tidy = (v: number): number => Math.round(v * 100) / 100;

/**
 * The path of the hatch over a box (`y` is its top), in the chart's own
 * coordinates. Lines rise to the right at 45° on the chart's one lattice.
 *
 * A SMALL box (width plus height under two gaps) is not sure of a lattice
 * line worth seeing: the lattice may miss it or only clip a corner. It carries
 * ONE line of its own instead, through its middle, on a whole number where the
 * box holds one, so it meets the pixel grid as the lattice's lines do. A mark
 * of any size therefore carries at least one line. In a box that is not small
 * some lattice line is always at least 3 from both ends of the box's diagonal
 * run. Empty for a box with no area to draw on.
 */
export function hatchPath(x: number, y: number, width: number, height: number): string {
  if (!(width > 0) || !(height > 0) || ![x, y, width, height].every(Number.isFinite)) return '';
  const [ix, iy] = [width > 4 * INSET ? INSET : 0, height > 4 * INSET ? INSET : 0];
  const [left, top, w, h] = [x + ix, y + iy, width - 2 * ix, height - 2 * iy];
  // a line is every point whose x plus y is one sum; the box holds the sums between its top-left corner's and its bottom-right corner's
  const [low, high] = [left + top, left + top + w + h];
  const sums: number[] = [];
  if (w + h < 2 * HATCH_GAP) {
    const [middle, whole] = [(low + high) / 2, Math.round((low + high) / 2)];
    sums.push(whole - low >= CORNER && high - whole >= CORNER ? whole : middle);
  } else {
    for (let s = Math.ceil((low + CORNER) / HATCH_GAP) * HATCH_GAP; s <= high - CORNER; s += HATCH_GAP) sums.push(s);
  }
  return sums
    .map((s) => {
      const c = s - low; // how far along the box's own left and top edges the line is
      const fromX = tidy(c <= h ? left : left + c - h); // it starts on the left edge, or on the bottom
      const toX = tidy(c <= w ? left + c : left + w); // and ends on the top edge, or on the right
      return `M${fromX},${tidy(s - fromX)}L${toX},${tidy(s - toX)}`; // y from the sum, so both ends are on the lattice exactly
    })
    .join('');
}
