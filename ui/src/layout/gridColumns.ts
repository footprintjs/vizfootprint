/**
 * THE GRID PRESET'S COLUMNS — equal cells, two rows once there are three charts or more, and never a chart
 * given less than the width its host says it draws in (`CockpitChart.minWidth`).
 *
 * The charts fill the grid row by row, so a column holds every chart whose place in the order falls in it.
 * A column holding a declared chart is never narrower than that chart's least width (CSS `minmax`), and the
 * rest of the band is shared equally among the columns, so the cells stay equal except where a chart needs
 * more. When the columns' least widths do not fit the band, the grid takes fewer columns (and so more rows),
 * the most that fit; when not even one column fits, it keeps its usual count and the chart says it is short.
 * Without a measured band, or without a declared width, it is the grid it always was.
 */
import type { FlowCell, FlowRoom } from './flowRows.js';

/** The grid's columns: how many, and the least chart frame width each must hold (0: none declared). */
export interface GridColumns {
  readonly cols: number;
  readonly least: readonly number[];
}

/** The usual grid for `n` charts: two rows once there are three or more, a pair side by side. */
function usualColumns(n: number): number {
  return Math.ceil(n / (n >= 3 ? 2 : 1));
}

/** The columns for `cells` on a band with this room. */
export function gridColumns(cells: readonly FlowCell[], room?: FlowRoom): GridColumns {
  const usual = usualColumns(cells.length);
  const none = { cols: usual, least: Array.from({ length: usual }, () => 0) };
  if (room === undefined || room.width <= 0 || !cells.some((c) => c.minWidth !== undefined)) return none;
  for (let cols = usual; cols >= 1; cols--) {
    const least = Array.from({ length: cols }, (_, j) => Math.max(0, ...cells.filter((_, i) => i % cols === j).map((c) => c.minWidth ?? 0)));
    const needs = least.reduce((sum, w) => sum + (w > 0 ? w + room.chrome : 0), 0) + room.gap * (cols - 1);
    if (needs <= room.width) return { cols, least };
  }
  return none;
}
