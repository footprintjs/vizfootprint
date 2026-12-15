/** Commit visx SVG marks using React callback refs. */
import type { MarkScreen } from '../../contract/locate.js';
import { markRefs, type Datum } from './markRefs.js';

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
  const { root, mark } = markRefs(screen, 0);
  return { root, bar: mark, point: mark };
}
