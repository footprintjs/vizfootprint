/**
 * THE SIGN OF "NOT KNOWN": a hatch, diagonal lines over the whole area of a
 * mark. It is a FILL sign on purpose. A mark's OUTLINE already says the
 * reader's own gesture (selected, excluded, brushed, the focus ring), so a
 * sign in the outline is covered the moment the reader touches the mark.
 *
 * The lines are computed and written as one path, each one cut to the box by
 * arithmetic. No `<pattern>`, no `<clipPath>`: those need an id, and this
 * library draws no id (two charts on one page, or a server render beside a
 * client one, would have to agree on it).
 */

/** How far apart the lines are, along either axis (4.2px between neighbours, measured across them). */
export const HATCH_GAP = 6;
/** The lines stay this far inside a box that has room, clear of its outline and of a rounded corner. */
const INSET = 1;

const tidy = (v: number): number => Math.round(v * 100) / 100;

/**
 * The path of the hatch over a box (`y` is its top). Lines rise to the right at
 * 45°, `HATCH_GAP` apart, and one of them always runs through the middle of
 * the box, so a mark of any size carries at least one. Empty for a box with no
 * area to draw on.
 */
export function hatchPath(x: number, y: number, width: number, height: number): string {
  if (!(width > 0) || !(height > 0) || ![x, y, width, height].every(Number.isFinite)) return '';
  const [ix, iy] = [width > 4 * INSET ? INSET : 0, height > 4 * INSET ? INSET : 0];
  const [left, top, w, h] = [x + ix, y + iy, width - 2 * ix, height - 2 * iy];
  // a line is every point whose distance from the left edge plus its distance from the top edge is `c`
  const middle = (w + h) / 2;
  const each = Math.ceil(middle / HATCH_GAP) - 1; // lines on either side of the middle one that still cross the box
  const segments: string[] = [];
  for (let k = -each; k <= each; k++) {
    const c = middle + k * HATCH_GAP;
    const from = c <= h ? [left, top + c] : [left + c - h, top + h]; // it starts on the left edge, or on the bottom
    const to = c <= w ? [left + c, top] : [left + w, top + c - w]; // and ends on the top edge, or on the right
    segments.push(`M${tidy(from[0]!)},${tidy(from[1]!)}L${tidy(to[0]!)},${tidy(to[1]!)}`);
  }
  return segments.join('');
}
