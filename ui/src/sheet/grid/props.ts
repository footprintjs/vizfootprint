import type { SortSpec } from 'vizfootprint/data';
import type { SheetArrangementProp, SheetArrangementValues } from '../arrangement.js';
import type { HoverState } from '../../charts/hover/index.js';
import type { SheetData } from '../types.js';

export interface SheetProps {
  /** The grid port — `sessionSheetData` in process, `httpSheetData` over a door. Memoize it: a new one is a new question. */
  readonly data: SheetData;
  /** Whose eyes: the declared view the window is read through (its own clause excluded, link responses applied). */
  readonly viewId?: string;
  /** The table the window is over — part of the cache's question and the grid's accessible name. */
  readonly table?: string;
  /** Default: every column the cursor sees. */
  readonly columns?: readonly string[];
  /** Present mode: the rows stay, the row-click door closes. */
  readonly readOnly?: boolean;
  /** A row click emits a point on the declared key column — wire it to the session's select. */
  readonly onSelect?: (field: string, value: unknown) => void;
  /**
   * The order the rows are in — the arrangement the TRACE holds at this cursor
   * (`sheetSortOf(state.layouts, viewId)`). The sheet renders it and never
   * remembers one of its own.
   */
  readonly sort?: readonly SortSpec[];
  /**
   * A header toggle asks for a new order; the host LANDS it
   * (`view.setSheetSort(viewId, next)`) and hands the answer back through
   * `sort`. Leave it out and there is no toggle — Present mode, and any host
   * that has not wired the act, read the order the trace holds.
   */
  readonly onSort?: (next: readonly SortSpec[] | undefined) => void;
  /** The columns the TRACE hides at this cursor (`sheetHiddenOf(state.layouts, viewId)`). The key column is never one of them. */
  readonly hidden?: readonly string[];
  /** The LEADING column order the trace holds (`sheetOrderOf`); columns it does not name follow in the engine's order. */
  readonly order?: readonly string[];
  /** How many leading columns stay put under horizontal scroll (`sheetFrozenOf`). Absent = one: the key alone. */
  readonly frozen?: number;
  /**
   * ONE DOOR for the other three props: a header menu item asks for one prop's
   * new value and the host LANDS it (`view.setSheetArrangement(viewId, prop,
   * value)`), handing the answer back through `hidden` / `order` / `frozen`.
   *
   * Leave it out and there are no menus and no "show all" — Present mode, and
   * any host that has not wired the act, read the arrangement the trace holds
   * and are told nothing about a door that is not there. The sort's law, applied
   * to the other three.
   */
  readonly onArrange?: (prop: SheetArrangementProp, value: SheetArrangementValues[SheetArrangementProp]) => void;
  /** The row the session's own clause holds, by its row id — marked, so a person sees which row they picked. */
  readonly selectedRowId?: string;
  /**
   * The dashboard's hover: rows ON A NAMED TABLE (`TableHover`). The grid reads the ids on its own `table`
   * (`hoverOn` — the hover's own, or the rows a held relation carried there); a row whose id is among them wears the
   * hover owner's look (`../charts/hover`) and says `hovered` in its description. A grid with no `table` lights
   * nothing: a row id names a row only within its table. A row is one row, so it is all hovered or not at all.
   */
  readonly hover?: HoverState;
  readonly rowHeight?: number;
  /** The OUTER height in pixels, frame included. Leave it out and the sheet measures the box it was given. */
  readonly height?: number;
  /** The table's data version at the cursor — part of the ask, so a refresh asks again. */
  readonly version?: string | null;
  /** The cursor commit — part of the ask, so time travel asks again. */
  readonly cursor?: string | null;
  readonly blockRows?: number;
  readonly maxBlocks?: number;
  readonly canvasMax?: number;
  readonly className?: string;
}
