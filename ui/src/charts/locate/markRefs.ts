import type { MarkScreen, ScreenMark } from '../../contract/locate.js';
import { copyBar, text } from '../../contract/screenBar.js';

// Bound host work before sorting or projecting a single page.
export const MAX_SCREEN_ROWS = 512;

export type Datum = Omit<ScreenMark, 'element' | 'outline' | 'numericBin'> & { readonly outline?: ScreenMark['outline'] };

/** Read each adapter field once before validation. Bin bounds need a separate grant. */
export function copyDrawnMark(mark: ScreenMark) {
  const { key, element } = mark;
  return { ...copyBar(mark), key, element };
}

/** A root or mark has to be present, visible and laid out on the current page. */
export function available(element: Element) {
  if (!element.isConnected || element.ownerDocument !== document) return false;
  if (element.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) === false) return false;
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0;
}

/** Each mark needs its own visible target within the root, even off the current page. */
export function validateElements(root: Element, marks: readonly ScreenMark[]) {
  const keys = new Set<string>();
  const elements = new Set<Element>();
  for (const { key, element } of marks) {
    if (!text(key)) return 'unsupported';
    if (keys.has(key) || elements.has(element)) return 'ambiguous';
    if (root === element || !root.contains(element) || !available(element)) return 'unavailable';
    keys.add(key);
    elements.add(element);
  }
  return undefined;
}

// Read only elements whose callback refs reached a committed render.
export function markRefs(screen: MarkScreen, omitted: number) {
  const marks = new Set<ScreenMark>();
  let detach: (() => void) | undefined;
  function bind({ key, label, measure, outline = 'none', plain, mean }: Datum) {
    // A new render may never commit. It cannot publish or delete anything
    // until React invokes this particular ref. Duplicate keys stay visible
    // to the common ambiguity check instead of overwriting a neighbour.
    let mounted: ScreenMark | undefined;
    return (element: Element | null) => {
      if (mounted) marks.delete(mounted);
      mounted = element ? { ...copyBar({ label, measure, outline, plain, mean }), key, element } : undefined;
      if (mounted) marks.add(mounted);
      if (detach) screen.changed?.();
    };
  }
  return {
    root(element: Element | null) {
      detach?.();
      detach = undefined;
      if (!element) return;
      let active = true;
      const release = screen.attach(() => {
        if (!active) return;
        if (marks.size > MAX_SCREEN_ROWS) return { element, marks: 'context_too_large', omitted };
        // Ref callbacks run in commit order. A keyed reorder need not touch
        // every ref, so ask the mounted root for their current drawing order.
        const ordered = Array.from(marks).sort((a, b) =>
          a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1);
        return { element, marks: ordered, omitted };
      });
      detach = () => {
        active = false;
        release();
      };
    },
    mark: bind,
  };
}
