import { momentOf } from 'vizfootprint/data';

// ── the shared date handling: one reader of a date cell, and the day in UTC ──

/**
 * A date cell's epoch milliseconds, or null when it names no moment — a
 * chart positions dates on a linear scale through this and SKIPS what it
 * cannot place (never guessed; the VizLine/VizHistogram discipline).
 *
 * It is the library's ONE reader of a date cell (`momentOf`, the rule a range
 * compares its ends by), so what a chart draws is what a range selects, in
 * every zone: `2020-01-05` is 00:00 UTC that day, a date-time with no zone is
 * UTC, and `Jan 5 2020`, `2026/01/04` or `2024-02-30` name no moment.
 */
export function epochOf(cell: unknown): number | null {
  return momentOf(cell);
}

/**
 * The day a date string names, as `YYYY-MM-DD` in UTC — tick labels stay short
 * even for full timestamps, and a day is the same day in every zone: the day of
 * the moment the string names (`2020-01-05T23:00:00-05:00` is `2020-01-06`).
 * Text that names no moment is answered as written, never trimmed into a day
 * it does not name.
 */
export function dayOf(iso: string): string {
  const epoch = momentOf(iso);
  return epoch === null ? iso : new Date(epoch).toISOString().slice(0, 10);
}

/** The largest epoch a `Date` can hold, either side of 1970 (ECMAScript's time range). */
const DATE_RANGE_MS = 8.64e15;

/**
 * An epoch as a date axis writes a bound: the day where it is a day's start (UTC midnight), the whole
 * instant otherwise, so two bounds inside one day are not written as the same day twice. An epoch no
 * `Date` can hold is written as its number, never thrown on.
 */
export function dateOfEpoch(epoch: number): string {
  if (!(Math.abs(epoch) <= DATE_RANGE_MS)) return String(epoch);
  // Date clips fractional milliseconds even though the scale draws their exact positions.
  if (!Number.isInteger(epoch)) return `${epoch} ms from 1970-01-01 00:00 UTC`;
  const iso = new Date(epoch).toISOString();
  return iso.endsWith('T00:00:00.000Z') ? dayOf(iso) : iso;
}
