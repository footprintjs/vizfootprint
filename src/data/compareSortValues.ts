import type { SortSpec } from './types.js';

/** Absent for a sort: null, undefined, or a number that is not a number — the absence law's cell states are the session's, not the engine's. */
function isAbsent(v: unknown): boolean {
  return v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v)) || (v instanceof Date && Number.isNaN(v.getTime())); // an invalid date is a date that is not one
}

/** The text of a value for the sort's last resort, or null when the value cannot say itself (a null-prototype object, a throwing toString) — it then sorts after everything. */
function textOf(v: unknown): string | null {
  if (typeof v === 'string') return v; // the common case pays no try
  try {
    return String(v);
  } catch {
    return null;
  }
}

/** The rank a present value sorts in: numbers, then dates, then booleans, then everything by its text, then what has no text. Ranks never mix, so the order is total. */
function rankOf(v: unknown): 0 | 1 | 2 | 3 | 4 {
  if (typeof v === 'string') return 3;
  if (typeof v === 'number') return 0;
  if (v instanceof Date) return 1;
  if (typeof v === 'boolean') return 2;
  return textOf(v) === null ? 4 : 3;
}

/** A difference that is a number: two infinities are equal (their difference is NaN), never a scramble — only the sign of a comparator is read, so an infinite difference is fine as it is. */
function finiteDiff(d: number): number {
  return Number.isNaN(d) ? 0 : d;
}

/** Two present values in ONE total order: by rank first, then within the rank — so `2`, `10` and `"100"` sort as 2, 10, "100", never in a loop. */
function comparePresent(a: unknown, b: unknown): number {
  const ra = rankOf(a);
  const rb = rankOf(b);
  if (ra !== rb) return ra - rb;
  if (ra === 0) return finiteDiff((a as number) - (b as number));
  if (ra === 1) return finiteDiff((a as Date).getTime() - (b as Date).getTime());
  if (ra === 2) return a === b ? 0 : a ? 1 : -1;
  if (ra === 4) return 0; // neither can say itself: equal, and source order decides
  const sa = textOf(a)!; // rank 3: the text exists
  const sb = textOf(b)!;
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/** Compare two cells under one table sort key. Equal cells retain source order after all keys have been compared. */
export function compareSortValues(a: unknown, b: unknown, sort: Pick<SortSpec, 'dir' | 'absent'>): number {
  const aAbsent = isAbsent(a);
  const bAbsent = isAbsent(b);
  if (aAbsent || bAbsent) {
    if (aAbsent === bAbsent) return 0;
    return (aAbsent ? -1 : 1) * (sort.absent === 'first' ? 1 : -1);
  }
  const order = comparePresent(a, b);
  return sort.dir === 'desc' ? -order : order;
}
