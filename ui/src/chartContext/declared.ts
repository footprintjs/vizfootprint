import type { ChartDescription } from './types.js';

/**
 * Each named view needs one committed owner. A host and a plot may require
 * the same view. Two descriptions claiming its address are ambiguous, even
 * if one would have been outside the dashboard's size limit.
 */
export function chartCoverage(
  expected: ReadonlySet<ReadonlySet<string>>,
  charts: ReadonlyMap<object, ChartDescription>,
) {
  if (!expected.size) return;
  const counts = new Map<string, number>();
  for (const group of expected) for (const address of group) counts.set(address, 0);
  for (const { viewId } of charts.values()) {
    const count = counts.get(viewId);
    if (count !== undefined) counts.set(viewId, count + 1);
  }
  // Failed or duplicate owners are already counted when their descriptions
  // are withheld. Only unmounted addresses add to that total.
  let missing = 0;
  for (const count of counts.values()) if (count === 0) missing++;
  return {
    missing,
    withhold(chart: ChartDescription) {
      const count = counts.get(chart.viewId);
      return count !== undefined && (count > 1 || chart.unavailable !== undefined);
    },
  };
}
