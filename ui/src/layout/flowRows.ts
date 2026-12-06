/**
 * THE FLOW BAND'S ROWS — how many rows the cockpit's weighted band needs so every chart gets the width
 * its host says it draws in (`CockpitChart.minWidth`).
 *
 * The flow band is one weighted row: each cell's share of the band's width is its weight over the row's.
 * A chart given less width than its plot needs is refused in words (`charts/refusal`), so a host that
 * knows a chart's least width declares it, and the band takes the FEWEST rows in which every chart's
 * share is at least that, keeping the charts in their order and splitting them as evenly as it can
 * (the first rows take one more). The rows share the band's height, so the cockpit still never scrolls.
 * When no number of rows gives every chart its width (a band too narrow even for one chart a row), the
 * rows that leave the fewest charts short are taken, and those charts say so themselves.
 *
 * One row, the band as it always was, whenever it already gives every chart its width, and whenever
 * the band is not measured yet (`room` absent: no layout, a test environment).
 */

/** A chart as the rows see it: its weight (default 1) and the least width its frame draws in, when the host knows it. */
export interface FlowCell {
  readonly weight?: number;
  readonly minWidth?: number;
}

/** The band's measured width, the gap between cells, and a cell's own chrome around its chart frame (padding and border), in px. */
export interface FlowRoom {
  readonly width: number;
  readonly gap: number;
  readonly chrome: number;
}

/** The chart frame's width a cell gets in a row: the row's width less its gaps, shared by weight, less the cell's chrome. */
export function flowShare(row: readonly FlowCell[], at: number, room: FlowRoom): number {
  const total = row.reduce((sum, c) => sum + (c.weight ?? 1), 0);
  return ((room.width - room.gap * (row.length - 1)) * (row[at]!.weight ?? 1)) / total - room.chrome;
}

/** `n` charts in `rows` rows, in order, as evenly as they go: the row lengths. */
export function evenRows(n: number, rows: number): number[] {
  return Array.from({ length: rows }, (_, r) => Math.floor(n / rows) + (r < n % rows ? 1 : 0));
}

/** How many charts a split leaves short of their least width. */
function shortOf(cells: readonly FlowCell[], lengths: readonly number[], room: FlowRoom): number {
  let start = 0;
  let short = 0;
  for (const length of lengths) {
    const row = cells.slice(start, start + length);
    row.forEach((c, i) => { if (c.minWidth !== undefined && flowShare(row, i, room) < c.minWidth) short++; });
    start += length;
  }
  return short;
}

/** The row lengths the flow band takes: the fewest rows leaving no chart short, else the fewest leaving the fewest short. */
export function flowRows(cells: readonly FlowCell[], room?: FlowRoom): number[] {
  if (cells.length === 0) return [];
  if (room === undefined || room.width <= 0) return [cells.length];
  let best = [cells.length];
  let fewest = Number.POSITIVE_INFINITY;
  for (let rows = 1; rows <= cells.length; rows++) {
    const lengths = evenRows(cells.length, rows);
    const short = shortOf(cells, lengths, room);
    if (short === 0) return lengths;
    if (short < fewest) {
      fewest = short;
      best = lengths;
    }
  }
  return best;
}
