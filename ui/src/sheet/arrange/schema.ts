import type { SortSpec } from 'vizfootprint/data';

/**
 * The synthetic identity a sheet's arrangement lands under — the library's
 * `layout:` namespace (LY-1). STATED here rather than imported, the same way
 * `LAYOUT_DASHBOARD_VIEW_ID` is one folder over: a host reading a poll's
 * layouts should not need a value import of `vizfootprint/branches` to read a
 * sort back. That makes it a COPY, so it is pinned byte-for-byte against
 * `LAYOUT_VIEW_PREFIX` in `arrangement.test.ts` (a test-only value import) —
 * drift here would land every sort under an identity the session no longer
 * routes as a layout note, and refuse the act on a view nobody declared.
 */
export const SHEET_LAYOUT_PREFIX = 'layout:';

/** The scope segment that says WHICH kind of thing is arranged. `layout:sheet:<viewId>` — one scope per sheet. */
export const SHEET_LAYOUT_KIND = 'sheet';

/** The arrangement prop the sort rides, beside the cockpit's `preset` / `order` / `focus`. */
export const SHEET_SORT_PROP = 'sort';

/** The prop the hidden columns ride: a JSON list of column names. */
export const SHEET_HIDDEN_PROP = 'hidden';

/** The prop the leading column order rides: a JSON list of names; columns it does not name follow in the engine's order. */
export const SHEET_ORDER_PROP = 'order';

/** The prop the frozen count rides: a JSON number — how many LEADING columns stay put under horizontal scroll. */
export const SHEET_FROZEN_PROP = 'frozen';

/**
 * The layout fold as a host holds it: scope → prop → value
 * (`SessionViewState.layouts`). Every reader here takes it, so a host never
 * has to restate the shape to read one prop back.
 */
export type SheetLayoutFold = Readonly<Record<string, Readonly<Record<string, string>>>>;

/**
 * WHAT EACH PROP'S VALUE IS — one table, so a door, a codec and a sentence can
 * never disagree about a prop's shape. The four readers, the writer, the words
 * and `SessionView.setSheetArrangement` are all typed off it, and adding a
 * fifth prop here makes the compiler name every place that must learn it.
 */
export interface SheetArrangementValues {
  /** The order the rows come in. `undefined` = the table's own. */
  readonly sort: readonly SortSpec[] | undefined;
  /** The columns a person took off the screen. `undefined` = none. */
  readonly hidden: readonly string[] | undefined;
  /** The LEADING order of the columns; anything unnamed follows in the engine's own order. `undefined` = the engine's. */
  readonly order: readonly string[] | undefined;
  /** How many leading columns stay put under horizontal scroll. `undefined` = one (the key alone). */
  readonly frozen: number | undefined;
}

/** Which of the four arrangement props an act is about. */
export type SheetArrangementProp = keyof SheetArrangementValues;

/** The layout SCOPE for one sheet: `sheet:<viewId>`. Two sheets on one dashboard never share an arrangement. */
export function sheetLayoutScope(viewId: string): string {
  return `${SHEET_LAYOUT_KIND}:${viewId}`;
}

/** The `viewId` a sheet's arrangement commit lands under: `layout:sheet:<viewId>`. */
export function sheetLayoutViewId(viewId: string): string {
  return `${SHEET_LAYOUT_PREFIX}${sheetLayoutScope(viewId)}`;
}
