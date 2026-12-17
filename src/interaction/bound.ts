/** First index >= target. With after, skip all ties for an inclusive range end. */
export function bound<T>(rows: readonly T[], key: (row: T) => number, target: number, after: boolean): number {
  let lo = 0, hi = rows.length;
  while (lo < hi) {
    const mid = lo + Math.floor((hi - lo) / 2);
    const value = key(rows[mid]!);
    if (value < target || (after && value === target)) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
