/** Binary lookup over one ascending snapshot of integer epoch milliseconds. */
export interface TimeIndex {
  readonly size: number;
  /** Every equidistant observation, including duplicates, in input order. */
  nearest(at: number, maxDistanceMs?: number): readonly number[];
  /** Inclusive in either direction, in input order. */
  range(start: number, end: number): readonly number[];
}

function instant(value: number) {
  if (!Number.isSafeInteger(value) || Math.abs(value) > 8.64e15) throw new RangeError('Expected epoch milliseconds within the Date range');
  return value;
}

export function createTimeIndex(times: readonly number[]): TimeIndex {
  const values = Array.from(times, instant);
  for (let i = 1; i < values.length; i++) {
    if (values[i]! < values[i-1]!) throw new RangeError('Expected ascending timestamps');
  }

  // First value >= target, or strictly greater for the exclusive upper boundary.
  function bound(target: number, upper = false): number {
    let lo = 0, hi = values.length;
    while (lo < hi) {
      const mid = lo + Math.floor((hi - lo) / 2);
      if (values[mid]! < target || (upper && values[mid] === target)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  function range(start: number, end: number): readonly number[] {
    const a = instant(start), b = instant(end);
    const lo = bound(Math.min(a, b)), hi = bound(Math.max(a, b), true);
    return Array.from({ length: hi - lo }, (_, i) => lo + i);
  }

  return {
    size: values.length,
    range,
    nearest(at, maxDistanceMs = Infinity) {
      const i = bound(instant(at));
      if (typeof maxDistanceMs !== 'number' || !(maxDistanceMs >= 0)) throw new RangeError('Expected a nonnegative time distance');
      if (!values.length) return [];
      const a = values[i-1] ?? values[i]!, b = values[i] ?? a;
      // A pair of valid Date endpoints can be farther apart than MAX_SAFE_INTEGER.
      const d0 = BigInt(at) - BigInt(a), d1 = BigInt(b) - BigInt(at);
      const left = d0 < 0n ? -d0 : d0, right = d1 < 0n ? -d1 : d1;
      if (left > maxDistanceMs && right > maxDistanceMs) return [];
      return range(left <= right ? a : b, right <= left ? b : a);
    },
  };
}
