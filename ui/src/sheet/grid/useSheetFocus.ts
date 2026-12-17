import { useCallback } from 'react';
import { cellOf, cellString } from 'vizfootprint/data';
import { clipboardRefusal, writeClipboard } from '../clipboard.js';
import { numberText } from '../../primitives/amount.js';
import { hoverOn, hoverPort, partlyOn } from '../../charts/hover/index.js';
import { scrollForRow } from './metrics.js';
import type { useSheetViewport } from './useSheetViewport.js';
import type { useSheetWindow } from './useSheetWindow.js';

export function useSheetFocus(
  sheetViewport: ReturnType<typeof useSheetViewport>,
  sheetWindow: ReturnType<typeof useSheetWindow>,
) {
  const {
    table, readOnly, onSelect, hover, sort, win,
    setNote, setScrollTop, focus, bodyRef, engineCanSort, metrics,
    visibleRows, firstIndex,
  } = sheetViewport;
  const { ordered } = sheetWindow;

  // the readout and `aria-sort` speak for the ROWS, never for the ask: an engine
  // that refused this order left them in the table's own, and saying otherwise
  // tells a screen reader a column is sorted when it is not
  const shownSort = engineCanSort ? sort : undefined;

  const positional = win?.positional ?? false;
  const canSelect = !readOnly && onSelect !== undefined;
  const rows = win?.rows ?? [];
  const rowIds = win?.rowIds ?? [];
  const hovered = hoverPort(hoverOn(hover, table), undefined, partlyOn(hover, table));
  const start = win?.start ?? 0;

  const scrollToRow = useCallback(
    (index: number): void => {
      const next = index < firstIndex ? scrollForRow(index, metrics) : index >= firstIndex + visibleRows ? scrollForRow(index - visibleRows + 1, metrics) : null;
      if (next === null) return;
      const clamped = Math.min(next, metrics.scrollMax);
      setScrollTop(clamped);
      const el = bodyRef.current;
      /* v8 ignore next -- the body is mounted whenever a key event can reach the grid; the guard keeps the type honest */
      if (el !== null) el.scrollTop = clamped;
    },
    [firstIndex, metrics, visibleRows],
  );

  /** The focused cell, or null when this window does not hold it (a scroll still in flight). */
  const focusedCell = (): { readonly column: string; readonly value: unknown } | null => {
    const column = ordered[focus.col];
    const row = rows[focus.row - start];
    return column === undefined || row === undefined ? null : { column, value: cellOf(row, column) };
  };

  /**
   * Ctrl/Cmd+C puts the FOCUSED CELL on the clipboard.
   *
   * A copy is a READ, so `readOnly` does not close this door — Present mode is
   * reading, and this is reading. (The same law `./ExportRows.tsx` states for a
   * whole window: `src/session/README.md`, "Export is a read that carries its
   * address".) One cell needs no receipt file; its address is the note, which
   * says WHICH column of WHICH row went.
   *
   * The value is written with the LIBRARY's `cellString`, not this file's
   * `cellText`: what leaves the system reads one way whether it leaves a cell at
   * a time or a window at a time, so a copied date is the ISO instant the CSV
   * would carry and a copied object is its JSON — never `[object Object]`.
   * `cellText` stays what it was, the DISPLAY's formatter.
   */
  const copyFocusedCell = async (cell: { readonly column: string; readonly value: unknown }): Promise<void> => {
    try {
      await writeClipboard(cellString(cell.value));
      // 1-based, the way the readout counts rows — one grid never numbers the same row two ways
      setNote(`copied ${cell.column} of row ${numberText(focus.row + 1)}`);
    } catch (error: unknown) {
      setNote(clipboardRefusal(error));
    }
  };

  return {
    shownSort, positional, canSelect, rows, rowIds, hovered,
    start, scrollToRow, focusedCell, copyFocusedCell,
  };
}
