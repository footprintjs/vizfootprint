/** One row's height in pixels — fixed, so a scroll position IS a row index. */
export const SHEET_ROW_HEIGHT = 28;

/** The tallest scroll canvas we will build: 1M rows × 28px is past what a browser lays out. */
export const SHEET_CANVAS_MAX = 10_000_000;

/** The status strip's height, reserved out of the sheet's own height so the readout never overlaps the rows. */
export const SHEET_STATUS_HEIGHT = 24;

/**
 * ONE column's width in pixels — what the frozen columns' sticky offsets are
 * measured in.
 *
 * A COPY of the stylesheet's `.vzf-sheet-cell { width }`, because `position:
 * sticky` needs a `left` in pixels and only the layout knows one. It is pinned
 * against `styles.css` in `Sheet.test.tsx`: drift would leave the second frozen
 * column overlapping the first, or floating away from it.
 */
export const SHEET_COLUMN_WIDTH = 148;

/** The arrange strip's height, paid for out of the body's — exactly as the find strip is. */
export const SHEET_ARRANGE_HEIGHT = 30;

/** The sheet's own 1px frame, top and bottom — the height a host gives is the OUTER one. */
export const SHEET_BORDERS = 2;

/** Rows fetched beyond the visible ones, so a small scroll is served from the block already held. */
export const OVERSCAN = 8;

/** The refusal a click on a positional table's row earns — said, never swallowed. */
export const POSITIONAL_REFUSAL = 'this table declares no row key — a row cannot be selected; declare `key` on the table';

/** What the scrollbar can do, and what it maps onto. */
export interface SheetMetrics {
  /** The scroll canvas's height — the true one, or the cap. */
  readonly canvasHeight: number;
  /** The largest `scrollTop` a browser will give: the canvas minus the box it scrolls in. */
  readonly scrollMax: number;
  /** How many whole rows the body shows. */
  readonly visibleRows: number;
  /** The last row that can be the FIRST one shown — at the bottom of the scroll. */
  readonly maxFirst: number;
}

/** The two ranges a virtualized grid lives between, from the count and the box it has. */
export function canvasMetrics(count: number, rowHeight: number, bodyHeight: number, canvasMax: number): SheetMetrics {
  const canvasHeight = Math.min(count * rowHeight, canvasMax);
  const visibleRows = Math.max(1, Math.floor(bodyHeight / rowHeight));
  return { canvasHeight, scrollMax: Math.max(0, canvasHeight - bodyHeight), visibleRows, maxFirst: Math.max(0, count - visibleRows) };
}

/** The first row a scroll position shows. Exact at both ends: 0 ↦ 0 and scrollMax ↦ maxFirst. */
export function rowAtScroll(scrollTop: number, metrics: SheetMetrics): number {
  if (metrics.scrollMax <= 0 || metrics.maxFirst <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, scrollTop / metrics.scrollMax));
  return Math.round(ratio * metrics.maxFirst);
}

/** Where the scrollbar must sit for a row to be the first one shown — the exact inverse of `rowAtScroll`. */
export function scrollForRow(index: number, metrics: SheetMetrics): number {
  if (metrics.maxFirst <= 0) return 0;
  return (Math.min(metrics.maxFirst, Math.max(0, index)) / metrics.maxFirst) * metrics.scrollMax;
}
