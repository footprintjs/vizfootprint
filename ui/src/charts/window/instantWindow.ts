import type { Span } from './gestureSpan.js';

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

/** Use the same bounds in the live note, the recorded gesture and replay. An axis of plain dates is written in plain dates. */
export function instantBounds([lo, hi]: Span, days = false): readonly [string, string] {
  const text = (at: number) => new Date(at).toISOString().slice(0, days ? 10 : undefined);
  return [text(lo), text(hi)];
}

const DAY = 86_400_000;

/** The first and last whole day inside a range, counted in days. */
const daysIn = ([lo, hi]: Span): Span => [Math.ceil(lo / DAY), Math.floor(hi / DAY)];

/** An axis of plain dates has a window to offer once its range holds more than one day's step. */
export function canZoomDays(full: Span): boolean {
  const [first, last] = daysIn(full);
  return canZoomInstants(full) && last - first > 1;
}

/** The nearest window that starts and ends on a day of the range, at least one day long. */
export function daySpan([lo, hi]: Span, full: Span): Span {
  if (lo <= full[0] && hi >= full[1]) return full;
  const [first, last] = daysIn(full);
  const days = Math.min(last - first, Math.max(1, Math.round((hi - lo) / DAY)));
  const start = Math.min(last - days, Math.max(first, Math.round(lo / DAY)));
  return [start * DAY, (start + days) * DAY];
}

/** An arrow key moves a window of days by one day at least, and one that touches the end it is moved toward not at all. */
export function dayStep(moved: Span, from: Span, full: Span, toward: number): Span {
  const end = toward > 0 ? 1 : 0;
  if (from[end] === full[end]) return from;
  const was = daySpan(from, full);
  return moved[0] === was[0] ? daySpan([was[0] + toward * DAY, was[1] + toward * DAY], full) : moved;
}

/**
 * A wheel that stopped less than a day from where it began: one day shorter or longer, at the end it moved further.
 * A window of one day gets no shorter. `exact` is where the wheel stood between the days.
 */
export function dayZoom(exact: Span, was: Span, full: Span): Span {
  const [lo, hi] = [exact[0] - was[0], exact[1] - was[1]];
  const next: Span = Math.abs(lo) > Math.abs(hi) ? [was[0] + Math.sign(lo) * DAY, was[1]] : [was[0], was[1] + Math.sign(hi) * DAY];
  return next[1] - next[0] < DAY ? was : daySpan(next, full);
}
