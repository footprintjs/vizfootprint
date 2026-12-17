import type { VizTableProps } from './types.js';
import { type JSX, useMemo, useId, useRef, useState, type KeyboardEvent } from 'react';
import { selectedSet, useBrightPredicate, inSet, markClass, dimClass } from '../../primitives/useSelection.js';
import { orderOf, useTableSort, type TableSortState } from '../VizTable/useTableSort.js';
import { missingSortField, sortRows } from '../VizTable/sortRows.js';
import { orderWords } from '../VizTable/orderWords.js';
import { useChartDescription } from '../../chartContext/useChartDescription.js';
import { CONTEXT_COLUMNS, rowNameOf, formatCell } from './labels.js';
import { type LocateQuestion, noPlace } from '../../contract/locate.js';
import { rowIdOf, useHoverVoice, markHover, hoverWords, hoverClass, hoverAttrs } from '../hover/index.js';
import { cellOf } from '../../contract/rowValues.js';
import { type RowLayout, rowInView, useLocator, revealRow } from '../locate/index.js';
import { useMarkScreen, markOutline } from '../markScreen.js';
import { slotValue } from '../../primitives/slotValues.js';
import type { ChartEmission } from 'vizfootprint/selection';
import { toggleInSetEmission, clickEmission } from '../../primitives/pointSelect.js';
import { useRovingFocus } from '../../primitives/rovingFocus.js';
import { numberText } from '../../primitives/amount.js';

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
