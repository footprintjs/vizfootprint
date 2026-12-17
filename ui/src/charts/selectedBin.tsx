/**
 * THE OUTLINE A SELECTED BIN WEARS when its bar cannot carry one: an ink outline with no fill
 * (`.vzf-hist-selected`), standing on the baseline round where the bin's bar is drawn. A selected mark
 * wears an ink stroke (`hover/README.md`), and a stroke needs something to go round: a bin that counts
 * nothing draws a bar of no height, which a browser does not draw at all, stroke and all, so the
 * selection was invisible. The outline is never shorter than `MIN_SELECTED_HEIGHT`, so a selected bin
 * that counts nothing (or a sliver) is still seen as selected. Its height is the selection's, not a
 * count: the bin's words and its axis still say the count.
 *
 * The overlaid histogram draws it for every selected bin, round its tallest group (`./groups`); the
 * ordinary histogram's own bar carries the stroke, so it draws this only when that bar is shorter than
 * the least height.
 */

/** The least height a selected bin's outline is drawn at, in pixels: twice its 2 px stroke, so it reads as a box round the bin, not a line on the baseline. */
import type { JSX } from 'react';
export const MIN_SELECTED_HEIGHT = 4;

export interface SelectedBinProps {
  /** The bin's two edges, placed. */
  readonly x0: number;
  readonly x1: number;
  /** Where the bin's bar tops out (the baseline itself when it counts nothing). */
  readonly top: number;
  /** The baseline the bar stands on. */
  readonly baseline: number;
}

/** The outline, inset a pixel each side as the bar is, at the bar's height or the least height, whichever is taller. */
export function SelectedBinOutline({ x0, x1, top, baseline }: SelectedBinProps): JSX.Element {
  const tall = baseline - top >= MIN_SELECTED_HEIGHT;
  return (
    <rect
      className="vzf-hist-selected"
      x={x0 + 1}
      y={tall ? top : baseline - MIN_SELECTED_HEIGHT}
      width={Math.max(1, x1 - x0 - 2)}
      height={tall ? baseline - top : MIN_SELECTED_HEIGHT}
      aria-hidden="true"
    />
  );
}
