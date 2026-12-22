import { sameSpan, type Span } from './gestureSpan.js';

/** Every gesture result must round-trip through the recorded ISO window and
 * the chart's integer-millisecond scale. Keep unrepresentable domains read-only. */
export function canZoomInstants(full: Span): boolean {
  return full.every(Number.isSafeInteger)
    && full[0] >= Date.parse('0001-01-01T00:00:00Z')
    && full[1] <= Date.parse('9999-12-31T23:59:59.999Z')
    && full[1] - full[0] > 1;
}

/** A zoom cannot collapse both endpoints onto the same millisecond. */
export function instantSpan([lo, hi]: Span, full: Span): Span {
  const first = Math.min(Math.round(lo), full[1] - 1);
  return [first, Math.max(first + 1, Math.round(hi))];
}

const DAY = 86_400_000;

/**
 * Use the same bounds in the live note, the recorded gesture and replay. On an axis of plain dates a window of whole
 * days is written in plain dates. One recorded there with clock times keeps them: cut to dates, its two ends could read as one.
 */
export function instantBounds([lo, hi]: Span, days = false): readonly [string, string] {
  const whole = days && lo % DAY === 0 && hi % DAY === 0;
  const text = (at: number) => new Date(at).toISOString().slice(0, whole ? 10 : undefined);
  return [text(lo), text(hi)];
}

/** The first and last whole day inside a range, counted in days. */
const daysIn = ([lo, hi]: Span): Span => [Math.ceil(lo / DAY), Math.floor(hi / DAY)];

/** An axis of plain dates has a window to offer once its range holds more than one day's step. */
export function canZoomDays(full: Span): boolean {
  const [first, last] = daysIn(full);
  return canZoomInstants(full) && last - first > 1;
}

/** The window this many days long that lies nearest to a span, inside the range. Where the range has no room for one it is the whole range. */
function daysNearest([lo, hi]: Span, days: number, full: Span): Span {
  const [first, last] = daysIn(full);
  if (days > last - first) return full;
  const start = Math.min(last - days, Math.max(first, Math.round((lo + hi) / 2 / DAY - days / 2)));
  return [start * DAY, (start + days) * DAY];
}

const lengthInDays = ([lo, hi]: Span): number => (hi - lo) / DAY;

/** The nearest window that starts and ends on a day of the range, at least one day long. */
export function daySpan(span: Span, full: Span): Span {
  return daysNearest(span, Math.max(1, Math.round(lengthInDays(span))), full);
}

/** Where a pan or a pinch leaves a window that was `from`: on the nearest days, or as it was where it came back to where it began. */
export function dayMove(exact: Span, from: Span, full: Span): Span {
  return sameSpan(exact, from, full, undefined) ? from : daySpan(exact, full);
}

/** An arrow key moves a window of days by one day at least, and one that touches the end it is moved toward not at all. */
export function dayStep(moved: Span, from: Span, full: Span, toward: number): Span {
  const end = toward > 0 ? 1 : 0;
  if (from[end] === full[end]) return from;
  const was = daySpan(from, full);
  return moved[0] === was[0] ? daySpan([was[0] + toward * DAY, was[1] + toward * DAY], full) : moved;
}

/**
 * Where a zoom leaves a window of days that was `from` and would now be `exact`, between the days: the nearest window
 * that is shorter after a zoom in and longer after a zoom out. So the smallest zoom moves one day, and one that comes
 * back to where it began moves nothing. No window is shorter than one day, so there a zoom in changes nothing.
 */
export function dayZoom(exact: Span, from: Span, full: Span): Span {
  if (sameSpan(exact, from, full, undefined)) return from;
  const [was, now] = [lengthInDays(from), lengthInDays(exact)];
  // in at one place and out at another: as long as it was, and only moved
  if (sameSpan([0, exact[1] - exact[0]], [0, from[1] - from[0]], full, undefined)) return daySpan(exact, full);
  const [first, last] = daysIn(full);
  const days = now < was ? Math.min(Math.max(1, Math.round(now)), Math.ceil(was) - 1, last - first) : Math.max(Math.round(now), Math.floor(was) + 1);
  return days < 1 ? from : daysNearest(exact, days, full);
}
