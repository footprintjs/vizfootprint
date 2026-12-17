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

/** Use the same bounds in the live note, the recorded gesture and replay. */
export function instantBounds([lo, hi]: Span): readonly [string, string] {
  return [new Date(lo).toISOString(), new Date(hi).toISOString()];
}
