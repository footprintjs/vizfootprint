import {
  useCallback,
  useEffect,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type UIEvent as ReactUIEvent,
} from 'react';
import { type Row, cellOf } from 'vizfootprint/data';
import { POSITIONAL_REFUSAL } from './metrics.js';
import type { useSheetViewport } from './useSheetViewport.js';
import type { useSheetWindow } from './useSheetWindow.js';
import type { useSheetFocus } from './useSheetFocus.js';
import type { useSheetFind } from './useSheetFind.js';

export function useGridKeys(
  sheetViewport: ReturnType<typeof useSheetViewport>,
  sheetWindow: ReturnType<typeof useSheetWindow>,
  sheetFocus: ReturnType<typeof useSheetFocus>,
  sheetFind: ReturnType<typeof useSheetFind>,
) {
  const {
    onSelect, setNote, setScrollTop, focus, setFocus, setFinding,
    bodyRef, headRef, focusPending, count, scrollMax, visibleRows,
  } = sheetViewport;
  const { keyField, ordered } = sheetWindow;
  const { positional, scrollToRow, focusedCell, copyFocusedCell } = sheetFocus;
  const { canFind, takeFindInput } = sheetFind;

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    // Ctrl/Cmd+F opens the strip — a READ, so Present mode does not close this
    // door (the same law the copy key follows one block down)
    if ((event.ctrlKey || event.metaKey) && (event.key === 'f' || event.key === 'F')) {
      // The browser's own find searches the WINDOW and this searches the TABLE,
      // so the key is taken out of the way — but ONLY when this port can answer
      // instead. A strip that can only refuse must not also cost a person the
      // find their browser already gave them (the copy key's law one block down:
      // prevented only because something IS going to happen). The strip still
      // opens either way, because a person who asked is owed the sentence.
      if (canFind) event.preventDefault();
      setFinding(true);
      // …and a key that WAS swallowed always does something: pressed with the
      // strip already open and the focus back in the rows, `finding` does not
      // change, so no effect fires and only this puts the caret back.
      takeFindInput();
      return;
    }
    // the copy key is not a MOVE, so it is judged before the movement switch and
    // leaves `focus` exactly where it was
    if ((event.ctrlKey || event.metaKey) && (event.key === 'c' || event.key === 'C')) {
      const cell = focusedCell();
      // nothing to copy: the browser's OWN copy is left alone rather than swallowed
      // for a copy that cannot happen, and the note says why the cell did not go
      if (cell === null) {
        setNote('the focused cell is not in this window yet — nothing was copied');
        return;
      }
      event.preventDefault(); // prevented only because a cell IS going to the clipboard
      void copyFocusedCell(cell);
      return;
    }
    const lastRow = Math.max(0, count - 1);
    const lastCol = Math.max(0, ordered.length - 1);
    const page = Math.max(1, visibleRows - 1);
    let row = focus.row;
    let col = focus.col;
    switch (event.key) {
      case 'ArrowDown':
        row = Math.min(lastRow, row + 1);
        break;
      case 'ArrowUp':
        row = Math.max(0, row - 1);
        break;
      case 'ArrowRight':
        col = Math.min(lastCol, col + 1);
        break;
      case 'ArrowLeft':
        col = Math.max(0, col - 1);
        break;
      case 'Home':
        col = 0;
        break;
      case 'End':
        col = lastCol;
        break;
      case 'PageDown':
        row = Math.min(lastRow, row + page);
        break;
      case 'PageUp':
        row = Math.max(0, row - page);
        break;
      default:
        return;
    }
    event.preventDefault();
    focusPending.current = { forAsk: null };
    setFocus({ row, col });
    scrollToRow(row);
  };

  // The focused cell takes the DOM focus after a keyboard move — never on first
  // paint, which would steal it from the page. The move may land on a row this
  // window does not hold yet, so the intent is KEPT until a render contains it.
  useEffect(() => {
    if (focusPending.current === null) return;
    /* v8 ignore next -- the body is mounted whenever a keyboard move can happen */
    const cell = bodyRef.current?.querySelector<HTMLElement>('[data-vzf-focused="true"]');
    if (cell === null || cell === undefined) return; // the row is still being read: wait for the render that holds it
    focusPending.current = null;
    cell.focus();
  });

  // a pointer press anywhere — in the grid or outside it — is a person choosing where they are: an
  // unhonoured keyboard move must not reach across the page afterwards
  useEffect(() => {
    const drop = (): void => {
      focusPending.current = null;
    };
    document.addEventListener('pointerdown', drop, true);
    return () => document.removeEventListener('pointerdown', drop, true);
  }, []);

  const selectRow = useCallback(
    (row: Row): void => {
      if (positional) {
        setNote(POSITIONAL_REFUSAL);
        return;
      }
      if (keyField === undefined) {
        setNote('the key column was not stated to the sheet — the window names it, so a data layer that omits it cannot be selected in');
        return;
      }
      setNote(null);
      /* v8 ignore next -- a row is only clickable when `onSelect` was given (see `canSelect`), so the empty arm is unreachable */
      onSelect?.(keyField, cellOf(row, keyField));
    },
    [keyField, onSelect, positional],
  );

  const refuseEdit = useCallback((column: string): void => {
    setNote(`${column} is a source column — the sheet is read-only in this version; annotate the row instead`);
  }, []);

  // the header is outside the scroll box (it must not scroll away vertically), so it is carried
  // sideways by hand — a wide table's names stay over their own columns
  // focus that LEFT the grid (never focus lost because a row scrolled out of the DOM, which names no new element)
  const onFocusOut = (event: ReactFocusEvent<HTMLDivElement>): void => {
    const to = event.relatedTarget;
    if (to !== null && !event.currentTarget.contains(to)) focusPending.current = null;
  };

  const onScroll = (event: ReactUIEvent<HTMLDivElement>): void => {
    const el = event.currentTarget;
    setScrollTop(Math.min(el.scrollTop, scrollMax));
    /* v8 ignore next -- the header is mounted whenever the body can scroll */
    if (headRef.current !== null) headRef.current.scrollLeft = el.scrollLeft;
  };

  return { onKeyDown, selectRow, refuseEdit, onFocusOut, onScroll };
}
