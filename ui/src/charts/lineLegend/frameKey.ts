import { runPositionOf, type LinePoint } from '../VizLine.js';
import { listedNames, type SeriesColor } from './series.js';
import type { SeriesAction } from '../lineSelection/controls.js';

export interface FrameSeriesKey {
  readonly names: readonly string[];
  readonly colorOf?: SeriesColor;
  readonly actions?: ReadonlyMap<string, SeriesAction>;
  /** An outline's dash for each name (`''` = solid): given, each entry shows a short stroke in its colour and dash instead of a square, as an overlaid histogram's groups are drawn. */
  readonly dashOf?: (name: string) => string;
  /**
   * A KEY THE WHOLE FRAME SHARES, under this heading: a grouped layer's groups,
   * which every grouped layer on the frame draws in one order and one set of
   * colours. The frame draws the first such key once, headed by it, however
   * many layers hand it, so a group is listed once. Absent = the layer's own key.
   */
  readonly heading?: string;
}

/** The stock renderer has already normalized each x to a band slot or a native run point. */
export function framedLineKey(points: readonly LinePoint[], requested: readonly string[], colorOf?: SeriesColor): FrameSeriesKey {
  const present = new Set<string | undefined>();
  for (const point of points) {
    if ('category' in point || runPositionOf(point) !== null) present.add(point.series);
  }
  return { names: listedNames([...present], requested), colorOf };
}
