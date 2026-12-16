/**
 * A DRAG THE LIBRARY READS IS ITS ALONE. Left to itself, a mouse drag also selects the page's text, and a
 * press on what is selected starts the browser's own drag, which cancels the pointer: after one range was
 * drawn on a chart, the next one was lost. `user-select: none` does not stop that: a selection made around an
 * element still covers it. So from the press until its pointer is lifted or cancelled the browser starts no
 * selection and no drag of its own (d3-drag's `dragDisable`). Nothing else is held back: the press still
 * moves the focus, and between gestures the page's text is selected and copied as always.
 */

/** What the browser would start from the same press. */
const ITS_OWN = ['selectstart', 'dragstart'] as const;
/** What ends the press. Another press by the same pointer says its release was never seen. */
const ENDS = ['pointerup', 'pointercancel', 'pointerdown'] as const;

/**
 * Does this press start a drag? The first button alone, and not with Ctrl, which opens the menu on a Mac (the
 * filter of d3-brush and d3-drag). Any other press draws no range and moves nothing. With Ctrl it may still be a
 * click: where no menu opens, it presses what it lands on.
 */
export function startsDrag({ button, ctrlKey }: { readonly button: number; readonly ctrlKey: boolean }): boolean {
  return !button && !ctrlKey;
}

/**
 * ONE DRAG IS ONE POINTER'S, the first that drew it: a second finger's press, move or release says nothing about it.
 * Its moves and its release are told by their id. A press is asked here: does `chart` still hold another `pointer`,
 * the one its drag in progress follows? A pointer whose release was never seen is held no more, so the next press draws.
 */
export function heldByAnother(chart: Element | null, pointer: number | null | undefined, press: { readonly pointerId: number }): boolean {
  return typeof pointer === 'number' && pointer !== press.pointerId && chart?.hasPointerCapture?.(pointer) === true;
}

/** Call it in `pointerdown`, once the press is known to begin a gesture. It lets go by itself. */
export function takeDrag({ pointerId, currentTarget }: { readonly pointerId: number; readonly currentTarget: Element }): void {
  // a selection does not leave the shadow tree it starts in; a pointer's release does
  const tree = currentTarget.getRootNode();
  const page = currentTarget.ownerDocument;
  const hold = (event: Event): void => event.preventDefault();
  const end = (event: Event): void => {
    if ((event as PointerEvent).pointerId !== pointerId) return;
    for (const type of ITS_OWN) tree.removeEventListener(type, hold, true);
    for (const type of ENDS) page.removeEventListener(type, end, true);
  };
  for (const type of ITS_OWN) tree.addEventListener(type, hold, true);
  for (const type of ENDS) page.addEventListener(type, end, true);
}
