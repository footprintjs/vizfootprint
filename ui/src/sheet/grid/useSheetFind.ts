import { useEffect, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { SheetFindAnswer, SheetFindRequest } from '../types.js';
import { SHEET_CANNOT_FIND, findFrom, findWords } from './find.js';
import type { useSheetViewport } from './useSheetViewport.js';
import type { useSheetFocus } from './useSheetFocus.js';

export function useSheetFind(
  sheetViewport: ReturnType<typeof useSheetViewport>,
  sheetFocus: ReturnType<typeof useSheetFocus>,
) {
  const {
    data, viewId, setNote, focus, setFocus, finding,
    setFinding, findText, focusPending, findRef, findSeq, count,
  } = sheetViewport;
  const { shownSort, scrollToRow } = sheetFocus;

  // ── the find strip: a READ that moves where you stand ──
  //
  // The door and the capability are read together: the capability is the CLAIM
  // and the method is the door, so a port that claims without wiring is treated
  // as refusing rather than as a page that silently does nothing.
  const findDoor = data.find;
  const canFind = data.capabilities.find && findDoor !== undefined;
  const findRefusal = data.capabilities.findRefusal ?? SHEET_CANNOT_FIND;

  /** One ask, in the SAME order and through the same eyes the window was read with — or the position would not be this window's offset. */
  const findAsk = (from: number, direction: 'forward' | 'backward'): SheetFindRequest => ({
    text: findText,
    from,
    direction,
    ...(shownSort !== undefined ? { sort: shownSort } : {}),
    ...(viewId !== undefined ? { viewId } : {}),
  });

  /**
   * Where a found row is: MARKED (the sheet's focused cell moves to it) and
   * scrolled into view — but the DOM focus stays in the input, because a person
   * mid-search is going to press Enter again. Esc is what hands the focus over.
   *
   * The mark survives a row this window does not hold yet: `focus` is state, and
   * the cell renders as focused the moment the window that holds it arrives.
   */
  const landFind = (answer: SheetFindAnswer, wrapped: 'top' | 'bottom' | null): void => {
    if (answer.position !== null) {
      setFocus({ row: answer.position, col: focus.col });
      scrollToRow(answer.position);
    }
    setNote(findWords(findText, answer, wrapped));
  };

  /**
   * Press "next" or "previous".
   *
   * WHY the empty ask is not judged here: the port already judges it (`bad-find`,
   * "a find needs something to look for — the text was empty") and one library
   * says that once. A second judge in the grid could disagree with it.
   *
   * WHY it may ask TWICE: neither direction wraps at the door — a walk that ran
   * out says so honestly (`position: null` with `matches > 0`) — so the WRAP is
   * this grid's decision, made once, and said out loud in the note.
   */
  const runFind = async (direction: 'forward' | 'backward'): Promise<void> => {
    /* v8 ignore next -- the strip renders no buttons at all when there is no door (see `canFind`), so this arm is unreachable from the DOM; it keeps the optional method honest for a host calling in */
    if (findDoor === undefined) return;
    const mine = ++findSeq.current;
    const { from, wrapped } = findFrom(focus.row, direction, count);
    const answer = await findDoor(findAsk(from, direction));
    if (mine !== findSeq.current) return; // a newer press already answered
    if (!answer.ok) {
      setNote(answer.rejected);
      return;
    }
    const end = direction === 'forward' ? 'top' : 'bottom';
    if (answer.position === null && answer.matches > 0 && !wrapped) {
      // nothing that way, but the view holds matches: come back round, once
      const again = await findDoor(findAsk(direction === 'forward' ? 0 : Math.max(0, count - 1), direction));
      if (mine !== findSeq.current) return;
      if (!again.ok) {
        setNote(again.rejected);
        return;
      }
      landFind(again, end);
      return;
    }
    landFind(answer, wrapped ? end : null);
  };

  /** Esc: the strip closes and the FOUND ROW takes the focus — through the same keep-until-it-arrives intent a keyboard move uses. */
  const closeFind = (): void => {
    setFinding(false);
    focusPending.current = { forAsk: null };
  };

  /**
   * The caret goes into the input, with what is there selected to type over.
   *
   * ONE owner, because two things ask for it: the effect below, when the strip
   * has just opened (the input does not exist until that render), and Ctrl+F
   * pressed while the strip is ALREADY open with the focus back in the rows —
   * where the effect cannot fire, because `finding` did not change. A no-op
   * before that first render, which is exactly what the effect is for.
   */
  const takeFindInput = (): void => {
    findRef.current?.select();
    findRef.current?.focus();
  };

  // the input takes the focus when the strip opens — never on first paint (the
  // strip is not open then), so the page's own focus is never stolen
  useEffect(() => {
    if (!finding) return;
    takeFindInput();
    // `takeFindInput` reads a ref and is re-made every render; the OPENING is the event
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finding]);

  const onFindKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeFind();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault(); // a form around the grid must not submit on a search
      void runFind(event.shiftKey ? 'backward' : 'forward');
      return;
    }
    // Ctrl+F while the strip is already open: the browser's own find stays shut,
    // and the person gets their text selected to type over
    if ((event.ctrlKey || event.metaKey) && (event.key === 'f' || event.key === 'F')) {
      event.preventDefault();
      event.currentTarget.select();
    }
  };

  return {
    canFind, findRefusal, runFind, closeFind, takeFindInput, onFindKeyDown,
  };
}
