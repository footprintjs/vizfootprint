/** Commit visx SVG marks using React callback refs. Neither package is a runtime dependency here. */
import { MAX_SCREEN_ROWS } from '../../contract/locate.js';
import type { MarkScreen, ScreenMark } from '../../contract/locate.js';

type Datum = Omit<ScreenMark, 'element' | 'outline'> & { readonly outline?: ScreenMark['outline'] };

export interface VisxBars {
  /** Pass to the surrounding svg or g as its ref. Unmount detaches the reader. */
  root(element: SVGSVGElement | SVGGElement | null): void;
  /** Pass the result to the visx Bar's innerRef. Use the same values that drew this bar. */
  bar(mark: Datum): (element: SVGRectElement | null) => void;
}

interface VisxMarks extends VisxBars {
  /** Pass to the innerRef of each drawn Circle in a line or scatter plot. */
  point(mark: Datum): (element: SVGCircleElement | null) => void;
}

/** Make once per chart, e.g. useMemo(() => attachVisx(screen), [screen]). */
export function attachVisx(screen: MarkScreen): VisxMarks {
  const marks = new Set<ScreenMark>();
  let detach: (() => void) | undefined;
  function bind({ key, label, measure, outline = 'none' }: Datum) {
    // A new render may never commit. It cannot publish or delete anything
    // until React invokes this particular ref. Duplicate keys stay visible
    // to the common ambiguity check instead of overwriting a neighbour.
    let mounted: ScreenMark | undefined;
    return (element: SVGRectElement | SVGCircleElement | null) => {
      if (mounted) marks.delete(mounted);
      mounted = element ? { key, label, measure, outline, element } : undefined;
      if (mounted) marks.add(mounted);
      if (detach) screen.changed?.();
    };
  }
  return {
    root(element) {
      detach?.();
      detach = undefined;
      if (!element) return;
      let active = true;
      const release = screen.attach(() => {
        if (!active) return;
        if (marks.size > MAX_SCREEN_ROWS) return { element, marks: 'context_too_large', omitted: 0 };
        // Ref callbacks run in commit order. A keyed reorder need not touch
        // every ref, so ask the mounted SVG for their current drawing order.
        const ordered = Array.from(marks).sort((a, b) =>
          a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1);
        return { element, marks: ordered, omitted: 0 };
      });
      detach = () => {
        active = false;
        release();
      };
    },
    bar: bind,
    point: bind,
  };
}
