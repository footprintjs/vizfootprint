import type { MarkScreen, ScreenMark } from '../../contract/locate.js';

// Bound host work before sorting or projecting a single page.
export const MAX_SCREEN_ROWS = 512;

export type Datum = Omit<ScreenMark, 'element' | 'outline' | 'numericBin'> & { readonly outline?: ScreenMark['outline'] };

// Read only elements whose callback refs reached a committed render.
export function markRefs(screen: MarkScreen, omitted: number) {
  const marks = new Set<ScreenMark>();
  let detach: (() => void) | undefined;
  function bind({ key, label, measure, outline = 'none' }: Datum) {
    // A new render may never commit. It cannot publish or delete anything
    // until React invokes this particular ref. Duplicate keys stay visible
    // to the common ambiguity check instead of overwriting a neighbour.
    let mounted: ScreenMark | undefined;
    return (element: Element | null) => {
      if (mounted) marks.delete(mounted);
      mounted = element ? { key, label, measure, outline, element } : undefined;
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
