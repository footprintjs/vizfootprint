import type { PaintedInterval } from './screen.js';

/** A tick returns a quarter pixel into its stroke so it has a measurable height.
 * Equal bounds share one horizontal stroke, with one address on each half. */
export function endTicks(marks: DocumentFragment, left: number, right: number, top: number, bottom: number) {
  const middle = (left + right) / 2;
  function tick(start: number, end: number, y: number, inset: number) {
    const path = marks.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M${start},${y}H${end}M${middle},${y}v${inset}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('aria-hidden', 'true');
    path.style.pointerEvents = 'stroke';
    marks.append(path);
    return path;
  }
  const lower = tick(left, top === bottom ? middle : right, bottom, -0.25);
  const upper = tick(top === bottom ? middle : left, right, top, 0.25);
  return { lower, upper };
}

/** Keep the reader's actual elements on an identical redraw. */
export function sameEndpoints(before: readonly PaintedInterval[], next: readonly PaintedInterval[], count: number): boolean {
  return before.length === count && next.length === count && before.every((a, i) => {
    const b = next[i]!;
    return a.x === b.x && a.low === b.low && a.high === b.high &&
      a.lower.isEqualNode(b.lower) && a.upper.isEqualNode(b.upper);
  });
}
