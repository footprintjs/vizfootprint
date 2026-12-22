/**
 * WHERE A TABLE ROW IS, AS A PART OF IT A PERSON CAN SEE. A row in a wide
 * table is wider than the frame it scrolls in, so the row's whole box has a
 * middle that may be scrolled out sideways: a pointer shown there, or a press
 * there, lands where nobody can see it. The place handed for a row is a part of
 * the row that is in view: one of its cells that the frame shows, cut to what
 * the frame shows of it, so its middle is on the row and in sight.
 *
 * THE STEPS of `rowInView`, measured when asked (a scroll or a resize moves
 * everything), and A PURE READ: nothing is scrolled, so a host's tour, an
 * annotation or an agent tool asking never moves the person's table.
 *  1. The frame's view: its client area in viewport pixels (inside its border,
 *     scrollbars left out), less what covers its top: the header cells that
 *     stay there (`.vzf-table thead th { position: sticky }` — it is the CELLS
 *     that stick, so they are measured, never the `thead`, whose box scrolls
 *     away with the rows). A row under them is covered, not seen.
 *  2. A row no part of which is inside the view vertically (above it, below
 *     it, or wholly under the header) is `scrolled-out`.
 *  3. The place is the first cell, in the row's order, whose part in view is
 *     at least {@link MIN_PRESS_WIDTH} wide, cut to the view; when no cell's
 *     part is that wide, the widest part in view. A cell that stays in view
 *     while the rest scroll (a frozen first column) is that cell.
 *
 * BRINGING A ROW INTO VIEW is a separate step, `revealRow`, which the port's
 * `reveal` runs (`../../contract/locate.ts`): the least VERTICAL scroll of the
 * frame (`scrollTop`) that shows the row whole below the header (a row taller
 * than the view is aligned to its top). Never sideways: which columns a person
 * is reading is theirs to choose. The browser's own `scrollIntoView({ block:
 * 'nearest' })` moves the least that shows an element too; it is not called,
 * because it would scroll every ancestor and the page sideways as well.
 *
 * NEVER A PLACE NOBODY CAN SEE. A frame with no room for a row (no width, or
 * all its height under the header) is `not-laid-out`; a row in view none of
 * whose cells shows (no cells, or only cells of no size) is `not-drawn`.
 * Whether the frame itself is inside the window or covered is the page's
 * question (`../../onScreen` · `seenAt`), not this one.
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
  /** The size in the page's layout, border and all. Beside the measured box it tells how much the frame is scaled. */
  readonly offsetWidth?: number;
  readonly offsetHeight?: number;
  scrollTop: number;
}

/** One table row and its cells, in the row's order. */
export interface MeasuredRow extends Measured {
  readonly cells: ArrayLike<Measured>;
}

/** The frame the row scrolls in, the header cells that stick to the frame's top (absent or empty: none), and the row. */
export interface RowLayout {
  readonly frame: ScrollFrame;
  readonly header?: ArrayLike<Measured> | null;
  readonly row: MeasuredRow;
}

/** The visible part of the row, or why there is none. */
export type RowInView = { readonly found: true; readonly box: ScreenBox } | { readonly found: false; readonly reason: Extract<NoPlaceReason, 'not-laid-out' | 'scrolled-out' | 'not-drawn'> };

/**
 * The least width, in CSS pixels, a cell's part in view must have to be the
 * place: WCAG 2.2's minimum target size (Success Criterion 2.5.8, 24 by 24 CSS
 * pixels), the width below which a press is no longer counted as one a person
 * can make. A sliver of a cell at the frame's edge (half a pixel scrolled in)
 * is narrower, so a later cell shown wider is chosen before it; only when no
 * cell shows that much is the widest part taken.
 */
export const MIN_PRESS_WIDTH = 24;

interface Span {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const spanOf = (box: ScreenBox): Span => ({ left: box.left, top: box.top, right: box.left + box.width, bottom: box.top + box.height });

/**
 * How many viewport pixels one pixel of the frame is, under a `transform` or a `zoom` of any ancestor: the measured size
 * over the laid-out one, as `getScale` of Floating UI reads it. The laid-out size is a whole number, so a difference
 * under one pixel is that rounding and no scale. 1 where there is nothing to compare.
 */
const scaleOf = (measured: number, laidOut = 0): number => (laidOut > 0 && measured > 0 && Math.abs(measured - laidOut) >= 1 ? measured / laidOut : 1);

/** A part of the page in viewport pixels, and how many of them one pixel of its scroll offsets is. */
interface View extends Span {
  readonly scaleX: number;
  readonly scaleY: number;
}

/**
 * What the frame shows rows in: its client area, below the lowest bottom of the header cells that cover its top. A client
 * size and a scroll offset are the frame's own pixels, so the one is multiplied by the scale and a move is divided by it.
 */
export function viewOf(frame: Omit<ScrollFrame, 'scrollTop'>, header: ArrayLike<Measured> | null | undefined, size: Pick<ScrollFrame, 'clientWidth' | 'clientHeight'> = frame): View {
  const box = frame.getBoundingClientRect();
  const [scaleX, scaleY] = [scaleOf(box.width, frame.offsetWidth), scaleOf(box.height, frame.offsetHeight)];
  const left = box.left + frame.clientLeft * scaleX;
  const top = box.top + frame.clientTop * scaleY;
  let under = top;
  for (let at = 0; at < (header?.length ?? 0); at += 1) under = Math.max(under, spanOf(header![at]!.getBoundingClientRect()).bottom);
  return { left, top: under, right: left + size.clientWidth * scaleX, bottom: top + size.clientHeight * scaleY, scaleX, scaleY };
}

const hasRoom = (view: Span): boolean => view.right > view.left && view.bottom > view.top;

/** The least vertical move that shows the row whole (its top, when it is taller than the view). For a move sideways, hand it the left and the right. */
export function nearestMove(row: Pick<Span, 'top' | 'bottom'>, view: Pick<Span, 'top' | 'bottom'>): number {
  if (row.top < view.top) return row.top - view.top;
  if (row.bottom > view.bottom) return Math.min(row.bottom - view.bottom, row.top - view.top);
  return 0;
}

/** The part of a row a person can see, read where the row is now: nothing is scrolled. */
export function rowInView(layout: RowLayout): RowInView {
  const { frame, header, row } = layout;
  const view = viewOf(frame, header);
  if (!hasRoom(view)) return { found: false, reason: 'not-laid-out' };
  const whole = spanOf(row.getBoundingClientRect());
  if (!(whole.bottom > view.top && whole.top < view.bottom)) return { found: false, reason: 'scrolled-out' };
  let widest: ScreenBox | undefined;
  for (let at = 0; at < row.cells.length; at += 1) {
    const cell = spanOf(row.cells[at]!.getBoundingClientRect());
    const left = Math.max(cell.left, view.left);
    const top = Math.max(cell.top, view.top);
    const right = Math.min(cell.right, view.right);
    const bottom = Math.min(cell.bottom, view.bottom);
    if (!(right > left && bottom > top)) continue;
    const part = { left, top, width: right - left, height: bottom - top };
    if (part.width >= MIN_PRESS_WIDTH) return { found: true, box: part };
    if (widest === undefined || part.width > widest.width) widest = part;
  }
  return widest === undefined ? { found: false, reason: 'not-drawn' } : { found: true, box: widest };
}

/** Scroll the frame vertically, by the least move, so the row shows whole below the header; a frame with no room is left as it is. */
export function revealRow(layout: RowLayout): void {
  const { frame, header, row } = layout;
  const view = viewOf(frame, header);
  if (!hasRoom(view)) return;
  const move = nearestMove(spanOf(row.getBoundingClientRect()), view);
  if (move !== 0) frame.scrollTop += move / view.scaleY;
}
