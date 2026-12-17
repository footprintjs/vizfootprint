import type { RenderSelection } from '../../contract/types.js';
import type { TableSortOrder, TableSortState } from '../VizTable/useTableSort.js';
import type { ChartEmission } from 'vizfootprint/selection';
import type { HoverPort } from '../hover/index.js';
import type { LocatePort, MarkScreen } from '../../contract/locate.js';

/** One row of table data — arbitrary fields, keyed by column name. */
export interface TableRow {
  readonly [field: string]: unknown;
}

export interface VizTableProps {
  /** The chart's accessible name — the prose plane's `altShort` lands here; absent = the chart names itself from its bindings. */
  readonly ariaLabel?: string;
  readonly viewId?: string;
  /** ALL rows (already crossfiltered by the consumer is NOT required — dim, never hide; see file header). */
  readonly data: readonly TableRow[];
  /** Which fields to render, in order. Kept sane by the consumer — the chart never guesses a "reasonable" count. */
  readonly columns: readonly string[];
  /** The field a row click selects by. Default `'id'`. */
  readonly idField?: string;
  /** Optional column header override (field -> display label). Defaults to the field name. */
  readonly labels?: Readonly<Record<string, string>>;
  /** The selected row's id (controlled). Omit it and the outline derives from `selection`'s own point clause. */
  readonly selected?: string | null;
  /**
   * The clause-addressable crossfilter selection (RP-1) — rows failing the
   * non-self clauses are DIMMED, never removed (the VizScatter pattern; see
   * file header). Build it with `selectionForView(state.selections, viewId, 'intersect', state.links, state.cleared)` — the graph decides which clauses reach this view (a `highlight` edge dims, a `none` edge never arrives) and a cleared source is remembered per its edge; the two-argument form applies every clause and ignores both.
   */
  readonly selection?: RenderSelection;
  /** Supply the current recorded sort, including null for source order: one key, or the whole order first key first. */
  readonly sort?: TableSortOrder;
  /** Number of controlled sort requests settled in order on this mount, including refusals. */
  readonly settledSortRequests?: number;
  /** Explanation shown when the renderer cannot apply a saved sort. */
  readonly sortNotice?: string;
  readonly onSortChange?: (sort: TableSortState | null) => void;
  readonly onEmit?: (emission: ChartEmission) => void;
  /**
   * The shared hover, as the charts take it (`hoverPort(keys, say, partly)`, `./hover`): rows by id, in
   * and out. A row whose id is hovered wears the hover look; pointing at a row, or focusing it, says
   * its id. A row's id is its id cell read once (`rowIdOf`: text as written, a number no further than 2^53 - 1 from
   * zero as its shortest decimal, a bigint as its decimal, so `1`, `1n` and `'1'` name one row; any other cell names none). Absent: the table neither shows nor says a hover.
   */
  readonly hover?: HoverPort;
  /** The host's locate port (`../contract/locate.ts`): asked where a row is (by its id, read as the hover reads it), the table answers with a part of the row in view (`rowInView`: its first cell the frame shows at least a press wide, below the header), and moves nothing; a row scrolled out of the frame is `scrolled-out` until the port's `reveal` scrolls the frame vertically to it. A table has no scale, so a value, a range or a box has no place in it. */
  readonly locate?: LocatePort;
  /** Read displayed numeric cells identified by the two screenColumns from this mount. */
  readonly screen?: MarkScreen;
  /** Both fields must be displayed columns. No hidden row field is used for the label or measure. */
  readonly screenColumns?: { readonly label: string; readonly measure: string };
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
}
