/** A rendered name may stand for several distinct cells. Only a single selectable cell can own a point. */
export interface LineSeriesPoint {
  readonly series?: string;
  /** The colour field's original cell. When omitted, the series string is the value. */
  readonly seriesValue?: unknown;
}

export type SeriesValue = string | number | boolean;

export function seriesIdentities(points: readonly LineSeriesPoint[]): ReadonlyMap<string, SeriesValue | null> {
  const identities = new Map<string, SeriesValue | null>();
  for (const point of points) {
    if (point.series === undefined) continue;
    const cell = 'seriesValue' in point ? point.seriesValue : point.series;
    const value = typeof cell === 'string' || typeof cell === 'boolean' || (typeof cell === 'number' && Number.isFinite(cell)) ? cell : null;
    const previous = identities.get(point.series);
    identities.set(point.series, previous === undefined || previous === value ? value : null);
  }
  return identities;
}
