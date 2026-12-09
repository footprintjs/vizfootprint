/**
 * THE ARITHMETIC OF A ZOOM GESTURE: one rule for a wheel, a pinch, a pan and a
 * key. A gesture holds one value of the axis under one place of the plot and
 * scales the span about it (d3-zoom's `translate(scale(t, k), p0, p1)`):
 *
 *   - `from` is the share of the way along the span where the held value stood
 *     when the gesture began (0 = the low end, 1 = the high end);
 *   - `to` is the share where it stands now (the same for a wheel and a key; the
 *     pointer's place for a pan; the middle of the two fingers for a pinch);
 *   - `k` is how much closer the chart looks: 2 halves the span, 1 keeps it.
 *
 * The arithmetic runs along the axis as it is drawn: on a logarithmic axis in
 * decades, so the held value stays under the pointer there too.
 *
 * THE ANSWER IS KEPT INSIDE THE WHOLE RANGE (`full`, what the axis draws with
 * no window): never wider than it, never past either end, and an answer as
 * wide as it IS it (the same pair, so a caller reads "no window" by identity
 * of the two numbers). It is never narrower than {@link MIN_WINDOW_SHARE} of
 * the whole range, nor than the span the gesture began on when that was
 * narrower still (a zoom in never widens).
 */
import type { ScaleKind } from '../../primitives/scales.js';

/** A span of an axis's values, low end first. */
export type Span = readonly [number, number];

/** One move of a gesture along one channel. */
export interface SpanMove {
  readonly from: number;
  readonly to: number;
  readonly k: number;
}

/** The narrowest window a gesture makes: one thousandth of the whole range (of its decades on a logarithmic axis). */
export const MIN_WINDOW_SHARE = 1 / 1000;

const along = (kind: ScaleKind | undefined, v: number): number => (kind === 'log' ? Math.log10(v) : v);
const valueAt = (kind: ScaleKind | undefined, t: number): number => (kind === 'log' ? 10 ** t : t);

/** Are two spans the same two numbers? */
export function sameSpan(a: Span, b: Span): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/**
 * The span a move leaves, kept inside the whole range. A move that moves
 * nothing (`k` 1, `from` = `to`), or whose numbers are not ones a span can be
 * made of, answers `start` as it is.
 */
export function gestureSpan(start: Span, full: Span, kind: ScaleKind | undefined, move: SpanMove): Span {
  const { from, to, k } = move;
  if (!(k > 0) || !Number.isFinite(k) || !Number.isFinite(from) || !Number.isFinite(to) || (k === 1 && from === to)) return start;
  const [a, b] = [along(kind, start[0]), along(kind, start[1])];
  const [lowest, highest] = [along(kind, full[0]), along(kind, full[1])];
  const whole = highest - lowest;
  const narrowest = Math.min(whole * MIN_WINDOW_SHARE, b - a);
  const length = Math.max(narrowest, (b - a) / k);
  if (!(length < whole)) return full;
  // the held value, and the low end that puts it at `to`; then held inside the whole range
  const held = a + from * (b - a);
  const low = Math.min(Math.max(held - to * length, lowest), highest - length);
  // an end standing on the whole range's end is that end, exactly, and no end passes it: a sum or an inverse can differ in the last bit
  return [
    low === lowest ? full[0] : Math.max(full[0], valueAt(kind, low)),
    low === highest - length ? full[1] : Math.min(full[1], valueAt(kind, low + length)),
  ];
}
