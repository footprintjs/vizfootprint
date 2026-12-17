/** Everything a keyboard could reach in the charts band (see the read-only effect). */
export const BAND_FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]';

/**
 * THE ONE EXEMPTION: a control that only ever NAVIGATES, marked by whoever
 * drew it. `<ProseText>` stamps it on a commit/bookmark anchor — a link in a
 * chart's words, or in a note, that goes to a moment in the story. Present
 * mode pauses ACTING; walking the story is the very thing it is for, so a
 * marked control keeps its tab stop and its click. (A saved-selection anchor
 * is deliberately NOT marked: applying a selection is an act.)
 *
 * Scoping by container instead was the wrong cut — the cockpit renders every
 * cell inside a `<ChartFrame>`, and a note IS a cell, so "outside the frame"
 * exempted a chart's caption while silently disabling every link inside a
 * note. What matters is what a control DOES, not where it sits.
 */
export const SEEK_ONLY = '[data-vzf-seek]';

/** Where a paused node's own tabindex is remembered, so Explore restores it exactly. */
export const WAS_TABINDEX = 'data-vzf-was-tabindex';

/** The keys that ACTIVATE a control. Everything else — Tab, Shift+Tab, Escape, the arrows — must always pass. */
export const ACTIVATION_KEYS = new Set([' ', 'Enter']);

/** The cell the pointer is over, of any cockpit on the page: real hit-testing when the engine has it, the event target otherwise. */
export function cellAt(e: PointerEvent): Element | null {
  const under =
    typeof document.elementFromPoint === 'function'
      ? document.elementFromPoint(e.clientX, e.clientY)
      : e.target instanceof Element
        ? e.target
        : null;
  return under?.closest('[data-chart]') ?? null;
}
