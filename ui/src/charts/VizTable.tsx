/**
 * `<VizTable>` — a sortable HTML table over the crossfiltered rows, row click
 * → point selection by the table's id field. Controlled like its siblings.
 *
 * SELECTION SEMANTICS (design call): DIM, never hide. `selection` is the SAME
 * clause-addressable crossfilter fold {@link VizScatter} takes (RP-1 — it
 * replaced the old flat keep-predicate): a row failing the non-self clauses
 * gets `.vzf-dim`, not removed — the two row-level (non-aggregated) charts
 * in this library share the rule. VizBar/VizMap instead RECOMPUTE their data
 * (a count per category/region) under a crossfilter; a table has no
 * aggregate to recompute, it has actual rows, so it follows VizScatter's
 * precedent, not theirs. Hiding would also make sorted row POSITIONS jump as
 * an unrelated view's selection changes — surprising for a component whose
 * whole point is a stable, scannable order. Dimming keeps every row
 * addressable (a dimmed row is still clickable, still sortable) while making
 * "what's currently included" visually honest. The table's OWN point
 * selection (row outline) also derives from the same fold when `selected`
 * is not explicitly given.
 *
 * Row click emits the R3 point shape `{ rawValue: id, encoding: { kind:
 * 'point', field: idField } }` on the id field; clicking the selected row
 * again clears it (`rawValue: undefined`) — exactly {@link VizBar} /
 * {@link VizMap}'s click-again-clears gesture.
 *
 * Column headers cycle a per-column sort: none -> ascending -> descending ->
 * none; clicking a DIFFERENT column starts fresh at ascending. `aria-sort`
 * reflects the live state so assistive tech reads it as a real sortable
 * table, not just styled markup. Numeric cells render with the shared
 * `.vzf-mono` token (monospace + tabular-nums) so digits align in a column.
 *
 * A standalone table keeps its sort locally. A host can pass the recorded
 * sort and listen to header changes. Restoring that sort only draws rows.
 *
 * A RECORDED ORDER OF SEVERAL KEYS (TanStack Table's sorting state, in the
 * library's names: an ordered list of `{ field, dir, absent? }`) is drawn
 * whole — the next key breaks the ties of the one before — or not at all: a
 * key no row carries leaves the rows in source order and says why. `aria-sort`
 * sits on the first key's header only (WAI-ARIA asks for one sorted header at
 * a time), every keyed header draws its arrow, and a line above the table says
 * the whole order in the session's words (`sortOrderWords`). A header click
 * asks for that one column, as a plain TanStack click does.
 *
 * ONE TAB STOP FOR THE WHOLE TABLE (the WAI-ARIA grid's roving `tabindex`,
 * `../primitives/rovingFocus.ts`). The rows are one list: Up and Down move
 * between them, Home and End go to the first and the last, Page Up and Page
 * Down move ten. A sortable header is a second list beside it: Left and Right
 * move between its cells, Down goes to the first row, Up from the first row
 * goes back to it. Exactly one row or header cell is in the tab order, the one
 * that last held focus, so Tab passes the table in one press and comes back
 * to where the person was. Enter and Space still select a row and sort a
 * column. Every row is still drawn; only the tab order changed.
 *
 * THE SHARED HOVER (`hover`, the charts' own port, `./hover`): a row whose id
 * is hovered wears the hover look and says so in its name, and pointing at a
 * row or focusing it says its id on the `hover` verb. A row is one row, so it
 * is hovered wholly, or only in part when the port says so.
 *
 * The consumer supplies which fields to show (`columns`) — the chart never
 * guesses a "sane" column count; that restraint lives at the call site,
 * where the actual data shape is known.
 */
import { useId, useMemo, useRef, useState } from 'react';
import { useChartDescription } from '../chartContext/useChartDescription.js';
import type { JSX, KeyboardEvent } from 'react';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from '../contract/types.js';
import { numberText } from '../primitives/amount.js';
import { clickEmission, toggleInSetEmission } from '../primitives/pointSelect.js';
import { slotValue } from '../primitives/slotValues.js';
import { useBrightPredicate, selectedSet, inSet, markClass, dimClass } from '../primitives/useSelection.js';
import { missingSortField, sortRows } from './VizTable/sortRows.js';
import { orderWords } from './VizTable/orderWords.js';
import { orderOf, useTableSort, type TableSortOrder, type TableSortState } from './VizTable/useTableSort.js';
import { cellOf } from '../contract/rowValues.js';
import { revealRow, rowInView, useLocator, type RowLayout } from './locate/index.js';
import { noPlace, type LocatePort, type MarkScreen, type LocateQuestion } from '../contract/locate.js';
import { useMarkScreen, markOutline } from './markScreen.js';
import { useRovingFocus } from '../primitives/rovingFocus.js';
import { hoverAttrs, hoverClass, hoverWords, markHover, rowIdOf, useHoverVoice, type HoverPort } from './hover/index.js';

export type { SortDirection, TableSortOrder, TableSortState } from './VizTable/useTableSort.js';

/** One row of table data — arbitrary fields, keyed by column name. */
export interface TableRow {
  readonly [field: string]: unknown;
}

/** Describe the first columns in display order, keeping the total beside them. */
const CONTEXT_COLUMNS = 12;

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

/** A cell's display text — nullish reads as an honest em-dash, never a blank that could be misread as an empty string. */
function formatCell(value: unknown): string {
  return value === null || value === undefined ? '—' : String(value);
}

/**
 * THE NAME A ROW IS DRAWN UNDER — its roving stop, its React key and its accessible label. A row the one reading
 * of a row id names (`rowIdOf`: text, a number no further than 2^53 - 1 from zero, a bigint) is named by that
 * text, the name its hover and its locate use, so `1`, `1n` and `'1'` are one row here too. A row with no name
 * (`true`, `null`, `NaN`, a number past 2^53 - 1) still needs a stop so the keyboard reaches it and a press
 * selects it: it keeps its `String` spelling for these alone, and is never hovered or located by it.
 */
function rowNameOf(cell: unknown): string {
  return rowIdOf(cell) ?? String(cell);
}

export function VizTable(props: VizTableProps): JSX.Element {
  const {
    viewId = 'table',
    data,
    columns,
    idField = 'id',
    labels,
    screen,
    selection,
    onEmit,
    width = 520,
    height = 340,
  } = props;

  // explicit `selected` wins; otherwise the outline derives from the fold's own point OR match clause (SET-1)
  const set = selectedSet(props.selected, selection);
  const keep = useBrightPredicate(selection);

  // the saved fields as one string, so a host that builds a new order object on every frame does not re-scan the rows
  const savedFields = JSON.stringify((props.sort === undefined ? null : orderOf(props.sort))?.map((key) => key.field) ?? []);
  const missingField = useMemo(() => missingSortField(data, JSON.parse(savedFields) as string[]), [data, savedFields]);
  const sortNotice = props.sortNotice ?? (missingField !== undefined
    ? 'The supplied rows do not carry the saved sort field. Rows are shown in the supplied order.'
    : undefined);
  const { sort, cycle } = useTableSort(missingField !== undefined ? null : props.sort, props.onSortChange, props.settledSortRequests);
  const sortNoticeId = useId();
  const sortOrderId = useId();
  const sorted = useMemo(() => sortRows(data, sort), [data, sort]);
  // an order of several keys is said whole; one key is said by its header's aria-sort, as before
  const orderLine = orderWords(sort, labels);
  const describedBy = [sortNotice ? sortNoticeId : undefined, orderLine ? sortOrderId : undefined].filter(Boolean).join(' ') || undefined;
  const visibleCount = keep ? data.filter(keep).length : data.length;
  const title = props.ariaLabel ?? (cycle
    ? `view ${viewId}: sortable rows — click a header to sort, click a row to select`
    : `view ${viewId}: rows — click a row to select`);
  // The rendered order may differ from a requested order. Dimmed rows remain in it.
  useChartDescription(() => ({
    viewId, kind: 'table', title: sorted.length ? title : 'no rows to show', marks: sorted.length, selection, outline: set, hover: props.hover,
    channels: {
      id: { field: idField },
      ...Object.fromEntries(columns.slice(0, CONTEXT_COLUMNS).map((field, i) => [`column${i + 1}`, { field, label: labels?.[field] }])),
    },
    partial: columns.length > CONTEXT_COLUMNS ? true : undefined,
    actions: sorted.length ? [
      ...(cycle && columns.length ? ['sort'] : []),
      ...(onEmit ? ['select'] : []),
      ...(props.hover?.say ? ['hover'] : []),
    ] : [],
    details: {
      columns: columns.length, matchingRows: visibleCount, sortKeys: sort?.length ?? 0,
      sortField: sort?.[0]?.field, direction: sort?.[0]?.dir, order: orderLine, sortNotice,
    },
  }));

  // WHERE IS A ROW ON SCREEN (`./locate`): a part of the row a person can see — one of its cells the frame
  // shows, cut to the frame and below the header cells that stick to its top (`rowInView`); never the whole
  // row, whose middle a wide table scrolls out sideways. A PURE READ: a row scrolled out of the frame is
  // `scrolled-out`, and only the port's separate `reveal` step scrolls the frame, vertically, to bring it in
  // (`revealRow`). The row is named by the one reading of a row id (`rowIdOf`), as the hover names it.
  // Whether the frame itself is in the window is the host's question (`../onScreen`).
  const frame = useRef<HTMLDivElement | null>(null);
  const header = useRef<HTMLTableSectionElement | null>(null);
  const body = useRef<HTMLTableSectionElement | null>(null);
  const rowFor = (question: LocateQuestion): HTMLTableRowElement | undefined => {
    if (question.kind !== 'mark' || question.mark.by !== 'row') return undefined;
    const id = rowIdOf(question.mark.id);
    const at = id === undefined ? -1 : sorted.findIndex((row) => rowIdOf(cellOf(row, idField)) === id);
    return at < 0 ? undefined : body.current?.rows[at];
  };
  // a drawn row is inside the frame and below the header, so both are on the page with it; the header's
  // CELLS are what stick (`.vzf-table thead th { position: sticky }`), so they are what is measured
  const layoutOf = (row: HTMLTableRowElement): RowLayout => ({ frame: frame.current!, header: header.current!.querySelectorAll('th'), row });
  const requested = screen && props.screenColumns;
  const pair = requested && columns.includes(requested.label) && columns.includes(requested.measure) ? requested : undefined;
  const screenMark = useMarkScreen(screen, frame, ['table', viewId, idField, pair?.label, pair?.measure], data.length,
    pair ? undefined : 'unsupported');
  const labelAt = pair ? columns.indexOf(pair.label) : -1;
  // The value and its name must both be in the table's own view, below the
  // sticky header. This check follows scrolling and never reveals a row.
  const inView = (cell: Element) => {
    const row = cell.parentElement as HTMLTableRowElement;
    const layout = layoutOf(row);
    return [cell, row.cells[labelAt]].every(part => part
      && part.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false
      && rowInView({
        frame: layout.frame, header: layout.header,
        row: { cells: [part], getBoundingClientRect: () => part.getBoundingClientRect() },
      }).found);
  };
  useLocator(
    props.locate,
    (question) => {
      if (question.kind !== 'mark') return noPlace(question, 'no-scale');
      if (question.mark.by !== 'row') return noPlace(question, 'not-answered');
      const element = rowFor(question);
      if (element === undefined) return noPlace(question, 'no-mark');
      const place = rowInView(layoutOf(element));
      return place.found ? { found: true, kind: 'box', box: place.box } : noPlace(question, place.reason);
    },
    (question) => {
      const element = rowFor(question);
      if (element !== undefined) revealRow(layoutOf(element));
    },
  );

  const emit = (id: string, key: unknown, additive: boolean): void => {
    // A ROW KEY IS A NAME FOR A VALUE TOO. The id this chart draws and keys its rows by is their name
    // (`rowNameOf`) — display text — while the row still holds what the column holds, so a
    // table over a numeric id column used to land `"7"` against cells holding `7`: a commit on the
    // record that keeps no row. The clause carries the CELL (`slotValue`, the one owner — the same
    // line every band chart's slot asks, so this gesture and a bar's cannot read one column two ways),
    // and only the name where the cell could be no clause value at all.
    const value = slotValue(id, key);
    // plain click: click-again-clears (VizMap's gesture); shift/⌘/ctrl-click toggles the row in the view's own SET (SET-1)
    const emission: ChartEmission = additive ? toggleInSetEmission(idField, value, set) : clickEmission(idField, value, set);
    onEmit?.(emission);
  };
  // ONE TAB STOP: the rows are one roving list and a sortable header another; `zone` says which of the
  // two holds the stop, and it is set by where focus last landed
  // each drawn row's id, and the roving list's keys: each id once, so rows sharing an id (unique ids
  // stay the caller's duty) are one item, held by the first of them, and the arrows still move past it.
  // A row's id is its name by the one reading of a row id (`rowNameOf`), so `1` and `'1'` are one item
  const rowIds = useMemo(() => sorted.map((row) => rowNameOf(cellOf(row, idField))), [sorted, idField]);
  const rowKeys = useMemo(() => [...new Set(rowIds)], [rowIds]);
  const rows = useRovingFocus({ keys: rowKeys });
  const head = useRovingFocus({ keys: columns, orientation: 'horizontal' });
  const [zone, setZone] = useState<'rows' | 'head'>('rows');
  const stopInHead = cycle !== undefined && zone === 'head';
  // the ONE row holding the stop: the first row with the stop's id
  const stopRow = stopInHead || rows.active === null ? -1 : rowIds.indexOf(rows.active);
  const voice = useHoverVoice(props.hover);

  const onRowKey = (e: KeyboardEvent<HTMLTableRowElement>, id: string, key: unknown): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      emit(id, key, e.shiftKey || e.metaKey || e.ctrlKey);
      return;
    }
    // up from the first row is the header, when it is a row of controls
    if (e.key === 'ArrowUp' && cycle !== undefined && id === rowKeys[0] && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      head.focusKey(head.active!);
      return;
    }
    rows.onKeyDown(e);
  };
  const onHeadKey = (e: KeyboardEvent<HTMLTableCellElement>, field: string, sortBy: (field: string) => void): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      sortBy(field);
      return;
    }
    if (e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      rows.focusKey(rowKeys[0]!);
      return;
    }
    head.onKeyDown(e);
  };

  const keyed = (field: string): TableSortState | undefined => sort?.find((key) => key.field === field);
  // WAI-ARIA: one sorted header at a time — the first key's
  const ariaSortFor = (field: string): 'ascending' | 'descending' | 'none' => {
    const first = sort?.[0];
    if (first?.field !== field) return 'none';
    return first.dir === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <div
      className={`vzf-chart vzf-table-frame${props.className ? ' ' + props.className : ''}`}
      style={{ width, height }}
      data-vzf-chart="table"
    >
      {sortNotice && <p role="status" id={sortNoticeId}>{sortNotice}</p>}
      {orderLine && <p className="vzf-table-order vzf-soft" id={sortOrderId}>{orderLine}</p>}
      {data.length === 0 ? (
        <div className="vzf-empty" role="status">
          no rows to show
        </div>
      ) : (
        <>
          {keep && (
            <div className="vzf-table-status vzf-soft" role="status">
              {numberText(visibleCount)} of {numberText(data.length)} rows match the current selection
            </div>
          )}
          <div ref={frame} className="vzf-table-scroll" style={{ maxHeight: height }}
            onScroll={screen ? () => screen.changed?.() : undefined}>
            <table
              className="vzf-table"
              aria-describedby={describedBy}
              aria-label={title}
            >
              <thead ref={header}>
                <tr>
                  {columns.map((field) => (
                    <th
                      key={field}
                      data-vzf="column-header"
                      data-field={field}
                      scope="col"
                      aria-sort={ariaSortFor(field)}
                      {...(cycle && {
                        ...head.itemProps(field),
                        tabIndex: stopInHead && head.active === field ? 0 : -1,
                        'aria-label': `sort by ${labels?.[field] ?? field}`,
                        onClick: () => cycle(field),
                        onFocus: () => {
                          head.itemProps(field).onFocus();
                          setZone('head');
                        },
                        onKeyDown: (e: KeyboardEvent<HTMLTableCellElement>) => onHeadKey(e, field, cycle),
                      })}
                    >
                      {labels?.[field] ?? field}
                      {keyed(field) && (
                        <span className="vzf-sort-arrow" aria-hidden="true">
                          {keyed(field)!.dir === 'asc' ? ' ▲' : ' ▼'}
                        </span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody ref={body}>
                {sorted.map((row, i) => {
                  // the row's own key cell, and the NAME the chart draws it under (`rowNameOf`) — the roving
                  // stop, the react key and the accessible label read the name; the CLAUSE reads the cell, and
                  // the outline asks the view's own set by the set's rule (`inSet`, a condition on values)
                  const key = cellOf(row, idField);
                  const id = rowNameOf(key);
                  const isSelected = inSet(String(key), set);
                  const isKept = keep ? keep(row) : true;
                  // the hover owner's one question, for a mark of one row; a row id is its id cell read once (`rowIdOf`)
                  const h = markHover(props.hover, [rowIdOf(key)]);
                  const said = hoverWords(h);
                  const roving = rows.itemProps(id);
                  const first = rowIds.indexOf(id) === i;
                  // Read the displayed label once, including when its column is a getter.
                  const label = pair && cellOf(row, pair.label);
                  const heard = voice.both(h, id);
                  return (
                    <tr
                      key={id}
                      ref={first ? roving.ref : undefined}
                      className={`vzf-table-row${markClass(String(key), set)}${dimClass(isKept)}${hoverClass(h)}`}
                      {...hoverAttrs(h)}
                      tabIndex={i === stopRow ? 0 : -1}
                      aria-selected={isSelected && !set.exclude}
                      aria-label={`row ${id}${isSelected ? (set.exclude ? ' excluded' : ' selected') : ''}${said === undefined ? '' : ` — ${said}`}`}
                      onClick={(e) => emit(id, key, e.shiftKey || e.metaKey || e.ctrlKey)}
                      onKeyDown={(e) => onRowKey(e, id, key)}
                      onKeyDownCapture={heard.onKeyDownCapture}
                      onPointerEnter={heard.onPointerEnter}
                      onPointerLeave={heard.onPointerLeave}
                      onPointerDown={heard.onPointerDown}
                      onBlur={() => {
                        roving.onBlur();
                        heard.onBlur?.();
                      }}
                      onFocus={() => {
                        roving.onFocus();
                        setZone('rows');
                        heard.onFocus?.();
                      }}
                    >
                      {columns.map((field) => {
                        const value = pair?.label === field ? label : cellOf(row, field);
                        return (
                          <td key={field} className={typeof value === 'number' ? 'vzf-mono' : undefined}
                            ref={pair?.measure === field && typeof value === 'number' && Number.isFinite(value)
                              && (typeof label === 'string' || typeof label === 'number') ? screenMark?.({
                                address: [id], label: String(label), measure: value, outline: markOutline(isSelected, set.exclude), plain: true, inView,
                              }) : undefined}>
                            {formatCell(value)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
