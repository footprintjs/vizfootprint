import { useEffect, useRef, useState } from 'react';
import type { SheetArrangementProp, SheetArrangementValues } from '../arrangement.js';
import { createBlockCache, type BlockCache } from '../blockCache.js';
import type { SheetColumn, SheetWindow } from '../types.js';
import {
  SHEET_ROW_HEIGHT,
  SHEET_CANVAS_MAX,
  SHEET_STATUS_HEIGHT,
  SHEET_ARRANGE_HEIGHT,
  SHEET_BORDERS,
  OVERSCAN,
  canvasMetrics,
  rowAtScroll,
} from './metrics.js';
import { nextSort } from './status.js';
import { SHEET_FIND_HEIGHT } from './find.js';
import type { SheetProps } from './props.js';

export function useSheetViewport(props: SheetProps) {

  const { data, viewId, table, columns, readOnly = false, onSelect, selectedRowId, hover = null, sort, onSort, hidden, order, frozen, onArrange, version, cursor, className } = props;
  const rowHeight = props.rowHeight ?? SHEET_ROW_HEIGHT;
  const canvasMax = props.canvasMax ?? SHEET_CANVAS_MAX;

  const [facets, setFacets] = useState<readonly SheetColumn[]>([]);
  const [win, setWin] = useState<SheetWindow | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [cannotSort, setCannotSort] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [measured, setMeasured] = useState(0);
  const [focus, setFocus] = useState<{ readonly row: number; readonly col: number }>({ row: 0, col: 0 });
  // the find strip: open or not, and what is typed in it. A find is a READ, so
  // none of this is state about the DATA — it is state about where a person is
  // standing and what they are looking for.
  const [finding, setFinding] = useState(false);
  const [findText, setFindText] = useState('');
  // which header's arrange menu is open (by column name), or none. State about
  // where a person is standing — never about the arrangement, which is the trace's.
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const headRef = useRef<HTMLDivElement | null>(null);
  const seq = useRef(0);
  /**
   * A keyboard move's intent to take the DOM focus, and the ASK that will bring
   * the row it names (null until one is issued). It never outlives that ask: a
   * newer ask, a refusal, focus leaving the grid, or any pointer press drops
   * it — so a window that arrives minutes later can never reach across the page
   * and steal focus from whatever a person is typing in.
   */
  const focusPending = useRef<{ forAsk: number | null } | null>(null);
  const cannotSortRef = useRef<string | null>(null);
  const findRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  /** Which find is the current one: an answer from an older press is dropped rather than painted over a newer one (the window effect's `seq`, for the other read). */
  const findSeq = useRef(0);
  const cacheRef = useRef<BlockCache | null>(null);
  cacheRef.current ??= createBlockCache({ ...(props.blockRows !== undefined ? { blockRows: props.blockRows } : {}), ...(props.maxBlocks !== undefined ? { maxBlocks: props.maxBlocks } : {}) });
  const cache = cacheRef.current;

  // ── the arrangement: the host's act, never this component's memory ──
  // `askSort` is undefined exactly when the host wired no door, which is what
  // closes the toggle — the rule `canSelect` already follows one field over.
  const askSort = onSort === undefined ? undefined : (field: string): void => onSort(nextSort(sort, field));
  /**
   * ONE arrangement act, asked of the host. Typed per prop, so a menu item can
   * never hand `frozen` a list of names even though the PROP itself is two plain
   * arguments to the host — the pairing is checked where the values are built.
   */
  const ask = <P extends SheetArrangementProp>(prop: P, value: SheetArrangementValues[P]): void => onArrange?.(prop, value);
  // the three menus need a door and a person who is not merely READING: Present
  // mode closes them exactly as it closes the sort toggle and the row click
  const canArrange = !readOnly && onArrange !== undefined;
  // WHY: the window effect must be able to hand a refused sort BACK to the host
  // without re-asking for a window every time the host re-renders its callback.
  // It carries the ACT DOOR, not the raw callback: Present mode closes that door
  // exactly as it closes the toggle, because handing a sort back LANDS a commit —
  // a person who only opened a story must not write to the trace they are reading.
  const onSortRef = useRef<SheetProps['onSort']>(onSort);
  onSortRef.current = readOnly ? undefined : onSort;
  /**
   * The arrangement already handed back as refused. WHY it is remembered: the
   * refusal grows the header by a line, which shrinks `limit` — a dep of the
   * window effect — so the effect re-runs and is refused again BEFORE an
   * asynchronous host has landed the clear. Without this, one refused order
   * lands two "sort cleared" commits and asks the engine twice.
   */
  const handedBack = useRef<string | null>(null);

  // ── the box: the host's height, or the one the sheet was actually given ──
  const givenHeight = props.height;
  useEffect(() => {
    if (givenHeight !== undefined) return; // the host owns the height
    const el = rootRef.current;
    /* v8 ignore next -- the root is mounted before any effect runs */
    if (el === null) return;
    const read = (): void => setMeasured(el.getBoundingClientRect().height);
    read();
    if (typeof ResizeObserver === 'undefined') return; // a host without one keeps the first measurement
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [givenHeight]);

  const outerHeight = givenHeight ?? measured;
  const count = win?.count ?? 0;
  // an engine that cannot sort says so IN the header, so the header takes a second line for the sentence
  const engineCanSort = data.capabilities.sort && cannotSort === null;
  // the TOGGLE needs three things: an engine that can answer, a door the act can
  // land through, and a person who is not merely READING — present mode closes
  // this door exactly as it closes the row-click one, because rearranging is an act
  const canSort = engineCanSort && !readOnly && askSort !== undefined;
  // WHY the height follows the ENGINE and not the toggle: only the engine has a
  // sentence to print, so only the engine costs a row of the table
  const headHeight = engineCanSort ? rowHeight : rowHeight * 2;
  // the strip is paid for out of the BODY, like the status strip and the header's
  // refusal line: a sheet given a height keeps it, whatever is open inside it
  const bodyHeight = Math.max(rowHeight, outerHeight - SHEET_BORDERS - headHeight - SHEET_STATUS_HEIGHT - (finding ? SHEET_FIND_HEIGHT : 0) - (menuFor !== null ? SHEET_ARRANGE_HEIGHT : 0));
  const metrics = canvasMetrics(count, rowHeight, bodyHeight, canvasMax);
  const { canvasHeight, scrollMax, visibleRows } = metrics;
  const firstIndex = rowAtScroll(scrollTop, metrics);
  const limit = visibleRows + OVERSCAN;

  // ── the schema: names, types and roles ──
  useEffect(() => {
    let live = true;
    // a sort refusal is a fact about ONE engine, so a NEW port has not refused
    // anything yet — the block cache forgets on a new question for the same reason
    cannotSortRef.current = null;
    handedBack.current = null;
    setCannotSort(null);
    void data
      .columns()
      .then((cols) => {
        if (!live) return;
        setFacets(cols);
        setSchemaError(null);
      })
      .catch((error: unknown) => {
        // the schema's failure is its own: a window that lands afterwards must not clear it
        if (live) setSchemaError(`the columns could not be read: ${error instanceof Error ? error.message : String(error)}`);
      });
    return () => {
      live = false;
    };
  }, [data]);

  return {
    data, viewId, table, columns, readOnly, onSelect,
    selectedRowId, hover, sort, hidden, order, frozen,
    version, cursor, className, rowHeight, facets, win,
    setWin, refused, setRefused, schemaError, cannotSort, setCannotSort,
    note, setNote, scrollTop, setScrollTop, focus, setFocus,
    finding, setFinding, findText, setFindText, menuFor, setMenuFor,
    rootRef, bodyRef, headRef, seq, focusPending, cannotSortRef,
    findRef, menuRef, findSeq, cache, askSort, ask,
    canArrange, onSortRef, handedBack, givenHeight, count, engineCanSort,
    canSort, headHeight, bodyHeight, metrics, canvasHeight, scrollMax,
    visibleRows, firstIndex, limit,
  };
}
