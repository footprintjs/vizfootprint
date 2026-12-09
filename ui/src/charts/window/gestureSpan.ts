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
 * wide as it IS it (the same pair). An end within {@link SPAN_TOLERANCE} of
 * the whole range's end is that end, so a zoom in and back out is the whole
 * range again and not a window a few last bits short of it. It is never narrower than {@link MIN_WINDOW_SHARE} of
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

/**
 * HOW CLOSE IS THE SAME PLACE: one billionth of the whole range (of its decades on a logarithmic axis).
 *
 * A gesture's arithmetic divides and multiplies floats, so a zoom in and back out lands a few last bits away from
 * where it began: over 2000 generated round trips the furthest was about three parts in 10^12 of the whole range.
 * The smallest move a person can make on purpose is one pixel of the narrowest window, about one part in 10^6 of
 * the whole range on a plot a thousand pixels wide. A billionth lies between the two, hundreds of times clear of
 * each, so it takes every round trip for what it is and no deliberate move for nothing.
 */
export const SPAN_TOLERANCE = 1e-9;

/**
 * And never finer than the numbers themselves: a range that lies far from zero for its length (1 000 000 to
 * 1 000 001) holds floats a ten-billionth of it apart, and a round trip there drifted about eight parts in 10^9.
 * There the tolerance is this many float steps of its larger end.
 */
const FLOAT_STEPS = 1024;

/** The distance along the axis within which two places are one, on this whole range. */
function slackOf(lowest: number, highest: number): number {
  return Math.max((highest - lowest) * SPAN_TOLERANCE, Math.max(Math.abs(lowest), Math.abs(highest)) * Number.EPSILON * FLOAT_STEPS);
}

/**
 * Are two spans the same two ends, within the tolerance ({@link SPAN_TOLERANCE}), along the axis as it is drawn?
 * This is how a gesture is judged to have ended where it began, and a span to be the whole range.
 */
export function sameSpan(a: Span, b: Span, full: Span, kind: ScaleKind | undefined): boolean {
  const slack = slackOf(along(kind, full[0]), along(kind, full[1]));
  return Math.abs(along(kind, a[0]) - along(kind, b[0])) <= slack && Math.abs(along(kind, a[1]) - along(kind, b[1])) <= slack;
}

/**
 * The span a move leaves, kept inside the whole range. A move that moves
 * nothing (`k` 1, `from` = `to`), or whose numbers are not ones a span can be
 * made of, answers `start` as it is. An end within the tolerance of the whole
 * range's end IS that end, and both ends there is `full` itself.
 */
export function gestureSpan(start: Span, full: Span, kind: ScaleKind | undefined, move: SpanMove): Span {
  const { from, to, k } = move;
  if (!(k > 0) || !Number.isFinite(k) || !Number.isFinite(from) || !Number.isFinite(to) || (k === 1 && from === to)) return start;
  const [a, b] = [along(kind, start[0]), along(kind, start[1])];
  const [lowest, highest] = [along(kind, full[0]), along(kind, full[1])];
  const whole = highest - lowest;
  const slack = slackOf(lowest, highest);
  const narrowest = Math.min(whole * MIN_WINDOW_SHARE, b - a);
  const length = Math.max(narrowest, (b - a) / k);
  if (!(length < whole)) return full;
  // the held value, and the low end that puts it at `to`; then held inside the whole range
  const held = a + from * (b - a);
  const low = Math.min(Math.max(held - to * length, lowest), highest - length);
  // an end within the tolerance of the whole range's end is that end, exactly: a quotient, a sum or an inverse differs in its last bits
  const atLowest = low - lowest <= slack;
  const atHighest = highest - (low + length) <= slack;
  if (atLowest && atHighest) return full;
  // and no end passes the whole range's
  return [
    atLowest ? full[0] : Math.max(full[0], valueAt(kind, low)),
    atHighest ? full[1] : Math.min(full[1], valueAt(kind, atLowest ? lowest + length : low + length)),
  ];
}
