/**
 * WHAT THE MARKS DOOR TAKES AND GIVES BACK — the shapes every kind shares.
 *
 * A door is handed a view's rows (all of them), the channels it draws with and
 * the selection that reaches it, and hands back the marks the chart draws plus
 * the rows that draw nothing, counted under the one reason each draws nothing.
 * Every row handed in is in exactly one place: `drawn` counts the rows inside
 * the marks, and the four counts of `undrawn` the rest, so
 * `drawn + filtered + noValue + notANumber + outside` is the number of rows.
 */
import type { RenderEncodings, RenderRow, RenderSelection } from '../types.js';

/** What every door is handed. */
export interface MarksInput {
  /** Every row of the view's table. The selection decides which are kept; a fixed axis (bins, categories) is read off all of them. */
  readonly rows: readonly RenderRow[];
  /** The channel → field the view draws with: its declared bindings, or the fold at the cursor (`RenderState.encodings`). */
  readonly encodings: RenderEncodings;
  /**
   * The selection that reaches the view (`selectionForView`). The rows its
   * filters keep are drawn (`keepPredicate`, the fold every built-in chart
   * narrows by); the view's own clause is left off, as crossfilter does.
   * Absent: every row is kept.
   */
  readonly selection?: RenderSelection;
  /**
   * The row field holding a row's id. Each mark lists its rows by it
   * (`rowIds`, one entry per row), so the shared hover and the locate port
   * work from the marks. A cell is read as an id by the shared rule
   * (`rowIdText` from `vizfootprint/data`, through `../../charts/hover` ·
   * `rowIdOf`): a text as written, a number no further than 2^53 - 1 from
   * zero as its shortest decimal (`7` is the row `"7"`), a bigint as its
   * decimal; a row with any other cell (a boolean, `null`, `NaN`, a Date, a
   * number past 2^53 - 1) is still listed, as a row with no id. Default
   * `'id'`.
   */
  readonly idField?: string;
}

/** Why a row draws nothing. One reason a row: the first that applies, in this order. */
export interface UndrawnRows {
  /** A filter that reaches the view keeps the row out. */
  readonly filtered: number;
  /** The row has no value on a channel the mark is drawn from (`null`, `undefined`, or no such cell). */
  readonly noValue: number;
  /** The row's value cannot be placed where a number is needed: not a finite number (or, on a date axis, not a date). */
  readonly notANumber: number;
  /** The row's value lies outside the axis the caller fixed: past the histogram's edges, or not among the bar's categories. */
  readonly outside: number;
}

/** One reason, by its key in {@link UndrawnRows}. */
export type UndrawnReason = keyof UndrawnRows;

/** What a door gives back: the marks, and every row accounted for. */
export interface PreparedMarks<M> {
  readonly marks: readonly M[];
  /** The rows inside the marks. */
  readonly drawn: number;
  /** The rows that draw nothing, by reason. Part of the answer, never dropped: missing is shown as missing. */
  readonly undrawn: UndrawnRows;
}
