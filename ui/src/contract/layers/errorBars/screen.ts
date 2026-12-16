import { MAX_SCREEN_ROWS, type MarkFrame, type ScreenMark } from '../../locate.js';

export interface PaintedInterval {
  readonly x: string | number;
  readonly low: number;
  readonly high: number;
  readonly lower: SVGPathElement;
  readonly upper: SVGPathElement;
}

/** Keep the two ends independently targetable. The shared screen reader checks
 * duplicate labels and keys, final geometry, permissions and the per-page bound. */
export function intervalFrame(element: SVGGElement, intervals: readonly PaintedInterval[], omitted: number): MarkFrame {
  if (intervals.length * 2 > MAX_SCREEN_ROWS) return { element, marks: 'context_too_large', omitted };
  const marks: ScreenMark[] = [];
  for (const { x, low, high, lower, upper } of intervals) {
    const key = JSON.stringify(x);
    marks.push(
      { key: key + '/low', label: x + ' · lower bound', measure: low, element: lower, outline: 'none', plain: true },
      { key: key + '/high', label: x + ' · upper bound', measure: high, element: upper, outline: 'none', plain: true },
    );
  }
  return { element, marks, omitted };
}
