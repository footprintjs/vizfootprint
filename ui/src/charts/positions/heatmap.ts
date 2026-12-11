import type { HeatmapCellDatum } from '../VizHeatmap.js';
import { missingPosition } from './missing.js';

/** Keep the existing sparse-count convention. An explicitly incomplete cell is unknown, even inside that grid. */
export function heatmapPositions(input: readonly HeatmapCellDatum[]) {
  const unknown = new Set<string>();
  const data = input.filter((cell) => {
    if (missingPosition(cell.y) || ('yCell' in cell && missingPosition(cell.yCell))) return false;
    if (missingPosition(cell.x0)) return false;
    if (missingPosition(cell.x1) || missingPosition(cell.count)) {
      unknown.add(`${cell.x0}|${cell.y}`);
      return false;
    }
    return true;
  });
  // A complete record at the same position supplies the value.
  for (const cell of data) unknown.delete(`${cell.x0}|${cell.y}`);
  return { data, unknown, noValue: input.length - data.length };
}
