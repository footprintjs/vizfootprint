import { useCallback, useEffect, useMemo } from 'react';
import { arrangeColumns, frozenCount } from '../arrangement.js';
import type { SheetColumn } from '../types.js';
import type { useSheetViewport } from './useSheetViewport.js';

export function useSheetWindow(sheetViewport: ReturnType<typeof useSheetViewport>) {
  const {
    data, viewId, table, columns, sort, hidden,
    order, frozen, version, cursor, facets, win,
    setWin, setRefused, setCannotSort, seq, focusPending, cannotSortRef,
    cache, onSortRef, handedBack, firstIndex, limit,
  } = sheetViewport;

  // ── the arranged projection: what is asked for, and what is drawn ──
  //
  // The key the WINDOW names (else the column the facets declared) is the one
  // the arrangement is measured from: never hidden, always first, and the first
  // of the frozen ones.
  const keyField = win?.key ?? facets.find((f) => f.key === true)?.name;
  // the columns this sheet KNOWS the table has: the host's projection when it
  // named one, else the schema the port answered. Empty until one of them lands.
  const baseKey = JSON.stringify(columns ?? facets.map((f) => f.name));
  const namesKey = JSON.stringify(win?.columns ?? []);
  const hiddenKey = JSON.stringify(hidden ?? []);
  const orderKey = JSON.stringify(order ?? []);
  // ONE owner of the whole rule (`arrangeColumns`), spent twice: over the columns
  // the sheet knows about (what the next window ASKS for) and over the columns the
  // engine ANSWERED (what the grid draws). The JSON keys stand in for the arrays'
  // identity — a new array with the same names is the same arrangement.
  const arrange = useCallback(
    (namesJson: string) => arrangeColumns(JSON.parse(namesJson) as string[], keyField, { order: JSON.parse(orderKey) as string[], hidden: JSON.parse(hiddenKey) as string[] }),
    [keyField, orderKey, hiddenKey],
  );
  // `asked` is arranged over every column the table HAS — which is why the readout's
  // hidden COUNT is read from it and never from `drawn`, where a hidden column is
  // already gone and the count would always answer zero
  const asked = useMemo(() => arrange(baseKey), [arrange, baseKey]);
  const drawn = useMemo(() => arrange(namesKey), [arrange, namesKey]);
  const ordered = drawn.columns;
  // A HIDDEN COLUMN IS NOT READ: the ask carries the arranged VISIBLE projection,
  // so the engine never ships a hidden column and `<ExportRows>` handed the same
  // projection walks the same ones. With no arrangement the ask is exactly what it
  // always was — the host's projection, or none at all.
  const arranges = (hidden?.length ?? 0) > 0 || (order?.length ?? 0) > 0;
  const knowsColumns = (columns ?? facets).length > 0; // the host's projection, or the schema — one of them has landed
  const projection = arranges && knowsColumns ? asked.columns : columns;
  // an arrangement CAN hide every column (no menu will do it, but a trace may hold
  // one): asking with an empty projection would show the whole table back, which is
  // the opposite of what the trace says, so nothing is asked and the status line says so
  const nothingLeft = projection !== undefined && projection.length === 0;
  // R6: a name the arrangement holds that this table does not have — reported only
  // once the sheet KNOWS the table's columns, or every name would look missing on
  // the first paint, before the schema has landed
  const missing = knowsColumns ? asked.missing : [];

  // ── one window per scroll stop: the block cache turns overlapping asks into one fetch ──
  const columnsKey = projection === undefined ? '' : JSON.stringify(projection);
  const sortKey = sort === undefined ? '' : JSON.stringify(sort);
  useEffect(() => {
    if (nothingLeft) return; // nothing to ask for — see `nothingLeft`
    let live = true;
    const controller = new AbortController();
    const mine = ++seq.current;
    const waiting = focusPending.current;
    if (waiting !== null) {
      // the first ask after a keyboard move is the one that will bring the row; ANY later ask supersedes the intent
      if (waiting.forAsk === null) waiting.forAsk = mine;
      else focusPending.current = null;
    }
    const parts = { ...(table !== undefined ? { table } : {}), ...(viewId !== undefined ? { viewId } : {}), ...(projection !== undefined ? { columns: projection } : {}), ...(sort !== undefined ? { sort } : {}), ...(version !== undefined ? { version } : {}), ...(cursor !== undefined ? { cursor } : {}) };
    void cache
      .window(parts, firstIndex, limit, (offset, size) =>
        data.rows({ ...(projection !== undefined ? { columns: projection } : {}), ...(sort !== undefined ? { sort } : {}), ...(viewId !== undefined ? { viewId } : {}), offset, limit: size }, { signal: controller.signal }),
      )
      .then((answer) => {
        if (!live || mine !== seq.current) return; // a window the scroll already left behind
        /* v8 ignore next -- the cache supersedes only an answer a newer ASK overtook, and this sheet's own guard above has already dropped that one; the arm keeps the contract honest for another host */
        if (answer === null) return; // superseded inside the cache: a fresher answer is already on screen
        if (answer.ok) {
          setWin(answer);
          setRefused(cannotSortRef.current); // a remembered sort refusal is not cleared by the next good window
          handedBack.current = null; // an order that WAS served is not one already handed back: the next refusal is a new one
          return;
        }
        focusPending.current = null; // the rows a keyboard move was waiting for did not come
        // an engine that cannot sort keeps the rows in the table's order — and it is remembered, so the
        // explanation stays in the header instead of flashing once and vanishing
        if (answer.reason === 'unsupported-sort') {
          cannotSortRef.current = answer.rejected;
          setCannotSort(answer.rejected);
          // The trace must not be left claiming an order the rows are not in, so
          // the sort is handed BACK to the host to clear — one honest act, not a
          // quiet local undo the record never hears about. A sheet with no door
          // (and a sheet in Present mode) has nobody to hand it to and says so in
          // the header instead. ONCE per refused order: see `handedBack`.
          if (handedBack.current !== sortKey) {
            handedBack.current = sortKey;
            onSortRef.current?.(undefined);
          }
        }
        setRefused(answer.rejected);
      })
      .catch((error: unknown) => {
        focusPending.current = null;
        if (live) setRefused(`the data layer threw: ${error instanceof Error ? error.message : String(error)}`);
      });
    return () => {
      live = false;
      controller.abort();
    };
    // `columnsKey`/`sortKey` stand in for the arrays' identity — a new array with the same names is the same question
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cache, data, table, viewId, columnsKey, sortKey, version, cursor, firstIndex, limit, nothingLeft]);

  const facetOf = useCallback((name: string): SheetColumn | undefined => facets.find((f) => f.name === name), [facets]);
  const numeric = useMemo(() => ordered.map((name) => facetOf(name)?.type === 'number'), [ordered, facetOf]);

  // ── the frozen columns: the key, plus however many the trace says ──
  //
  // ONE mechanism for all of them (the key was already sticky, on its own CSS
  // rule): each frozen cell is `position: sticky` at the CUMULATIVE offset of the
  // columns before it. The count starts at the key, so there is no zero — a grid
  // whose identity column scrolled away would be a grid nobody can read.
  const frozenAt = Math.min(frozenCount(frozen), ordered.length);

  return {
    keyField, asked, ordered, nothingLeft, missing, facetOf,
    numeric, frozenAt,
  };
}
