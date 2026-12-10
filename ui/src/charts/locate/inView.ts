/**
 * WHERE A TABLE ROW IS, AS A PART OF IT A PERSON CAN SEE. A row in a wide
 * table is wider than the frame it scrolls in, so the row's whole box has a
 * middle that may be scrolled out sideways: a pointer shown there, or a press
 * there, lands where nobody can see it. The place handed for a row is a part of
 * the row that is in view: the first of its cells that the frame shows, cut to
 * what the frame shows of it, so its middle is on the row and in sight.
 *
 * THE STEPS, measured when asked (a scroll or a resize moves everything):
 *  1. The frame's view: its client area in viewport pixels (inside its border,
 *     scrollbars left out), less the header that stays at its top (a sticky
 *     `thead`: a row under it is covered, not seen).
 *  2. A row above or below the view is scrolled into it, VERTICALLY ONLY, by
 *     the frame's own `scrollTop` (the least move that shows it whole; a row
 *     taller than the view is aligned to its top). Never sideways: which
 *     columns a person is reading is theirs to choose.
 *  3. The first cell, in the row's order, whose box meets the view is the
 *     place, cut to the view. A cell that stays in view while the rest scroll
 *     (a frozen first column) is that cell.
 *
 * NEVER A PLACE NOBODY CAN SEE. A frame with no room for a row (no width, or
 * all its height under the header) is `not-laid-out`; a row none of whose
 * cells can be brought into view (no cells, or only cells of no size) is
 * `not-drawn`. Whether the frame itself is inside the window or covered is the
 * page's question (`../../onScreen` · `seenAt`), not this one.
 *
 * The convention: the browser's own `scrollIntoView({ block: 'nearest',
 * inline: 'nearest' })` moves the least that shows an element, and so does
 * step 2; it is not called, because it would scroll every ancestor and the
 * page sideways too.
 */
import type { NoPlaceReason, ScreenBox } from '../../contract/locate.js';

/** Something measured in viewport CSS pixels (`getBoundingClientRect`). */
export interface Measured {
  getBoundingClientRect(): ScreenBox;
}

/** The element a table's rows scroll in: its box, its client area and its vertical scroll. */
export interface ScrollFrame extends Measured {
  readonly clientLeft: number;
  readonly clientTop: number;
  readonly clientWidth: number;
  readonly clientHeight: number;
  scrollTop: number;
}

/** One table row and its cells, in the row's order. */
export interface MeasuredRow extends Measured {
  readonly cells: ArrayLike<Measured>;
}

/** The frame the row scrolls in, the header that stays at the frame's top (absent: none), and the row. */
export interface RowLayout {
  readonly frame: ScrollFrame;
  readonly header?: Measured | null;
  readonly row: MeasuredRow;
}

/** The visible part of the row, or why there is none. */
export type RowInView = { readonly found: true; readonly box: ScreenBox } | { readonly found: false; readonly reason: Extract<NoPlaceReason, 'not-laid-out' | 'not-drawn'> };

interface Span {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const spanOf = (box: ScreenBox): Span => ({ left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height });

/** What the frame shows rows in: its client area, below the header that covers its top. */
function viewOf(frame: ScrollFrame, header: Measured | null | undefined): Span {
  const box = frame.getBoundingClientRect();
  const left = box.left + frame.clientLeft;
  const top = box.top + frame.clientTop;
  const under = header === null || header === undefined ? top : spanOf(header.getBoundingClientRect()).bottom;
  return { left, top: Math.max(top, under), right: left + frame.clientWidth, bottom: top + frame.clientHeight };
}

/** The least vertical move that shows the row whole (its top, when it is taller than the view). */
function nearestMove(row: Span, view: Span): number {
  if (row.top < view.top) return row.top - view.top;
  if (row.bottom > view.bottom) return Math.min(row.bottom - view.bottom, row.top - view.top);
  return 0;
}

/** The part of a row a person can see, scrolling it into the frame's view vertically first if it is above or below it. */
export function rowInView(layout: RowLayout): RowInView {
  const { frame, header, row } = layout;
  const view = viewOf(frame, header);
  if (!(view.right > view.left && view.bottom > view.top)) return { found: false, reason: 'not-laid-out' };
  const move = nearestMove(spanOf(row.getBoundingClientRect()), view);
  if (move !== 0) frame.scrollTop += move;
  // measured again: the scroll moved the row (and the frame may not have scrolled all the way)
  for (let at = 0; at < row.cells.length; at += 1) {
    const cell = spanOf(row.cells[at]!.getBoundingClientRect());
    const left = Math.max(cell.left, view.left);
    const top = Math.max(cell.top, view.top);
    const right = Math.min(cell.right, view.right);
    const bottom = Math.min(cell.bottom, view.bottom);
    if (right > left && bottom > top) return { found: true, box: { left, top, width: right - left, height: bottom - top } };
  }
  return { found: false, reason: 'not-drawn' };
}
