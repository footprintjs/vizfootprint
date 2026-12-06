import { runPositionOf, type LinePoint } from '../VizLine.js';
import { listedNames, type SeriesColor } from './series.js';
import type { SeriesAction } from '../lineSelection/controls.js';

export interface FrameSeriesKey {
  readonly names: readonly string[];
  readonly colorOf?: SeriesColor;
  readonly actions?: ReadonlyMap<string, SeriesAction>;
  /** An outline's dash for each name (`''` = solid): given, each entry shows a short stroke in its colour and dash instead of a square, as an overlaid histogram's groups are drawn. */
  readonly dashOf?: (name: string) => string;
}

/** The stock renderer has already normalized each x to a band slot or a native run point. */
export function framedLineKey(points: readonly LinePoint[], requested: readonly string[], colorOf?: SeriesColor): FrameSeriesKey {
  const present = new Set<string | undefined>();
  for (const point of points) {
    if ('category' in point || runPositionOf(point) !== null) present.add(point.series);
  }
  return { names: listedNames([...present], requested), colorOf };
}
