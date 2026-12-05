/** Sum and count at each stock line position, preserving the series and row order. */
export function lineBuckets<Key, Point extends { readonly series?: string; readonly value: number }>(
  points: readonly Point[],
  keyOf: (point: Point) => Key,
): Map<string | undefined, Map<Key, { sum: number; n: number }>> {
  const bySeries = new Map<string | undefined, Map<Key, { sum: number; n: number }>>();
  for (const p of points) {
    let buckets = bySeries.get(p.series);
    if (!buckets) {
      buckets = new Map();
      bySeries.set(p.series, buckets);
    }
    const key = keyOf(p);
    const b = buckets.get(key);
    if (b) {
      b.sum += p.value;
      b.n += 1;
    } else {
      buckets.set(key, { sum: p.value, n: 1 });
    }
  }
  return bySeries;
}
