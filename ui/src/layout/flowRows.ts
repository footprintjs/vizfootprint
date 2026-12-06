/**
 * THE FLOW BAND'S ROWS — how the cockpit's weighted band splits onto rows so every chart gets the width
 * its host says it draws in (`CockpitChart.minWidth`).
 *
 * The flow band is one weighted row: each cell's share of the band's width is its weight over its row's.
 * A chart given less width than its plot needs is refused in words (`charts/refusal`), so a host that
 * knows a chart's least width declares it. The band keeps the charts in their order and searches every
 * split into contiguous rows (a dynamic programme over the split points, so the cost is polynomial):
 *
 *   1. the fewest charts short of their least width (none, whenever some split gives every chart its width);
 *   2. then the fewest rows, because every extra row takes height from every chart;
 *   3. then the largest smallest slack — a declared chart's share less its least width, the least of them
 *      over the whole band — so the tightest chart has the most room to spare;
 *   4. an exact tie after that keeps the split whose last row starts latest (applied row by row, back to front).
 *
 * The rows share the band's height, so the cockpit still never scrolls. One row, the band as it always was,
 * whenever one row already gives every chart its width, and whenever the band is not measured yet (`room`
 * absent: no layout, a test environment). A band of more than `MAX_FLOW_CELLS` charts is not searched and
 * stays one row. Only the width is asked: more rows can leave a chart too short, which it then says itself.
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

/** The most charts the band searches splits for (the search is O(n⁴) at worst, about a million steps at the bound); past it the band stays one row. */
export const MAX_FLOW_CELLS = 32;

/** The chart frame's width a cell gets in a row: the row's width less its gaps, shared by weight, less the cell's chrome. */
export function flowShare(row: readonly FlowCell[], at: number, room: FlowRoom): number {
  const total = row.reduce((sum, c) => sum + (c.weight ?? 1), 0);
  return ((room.width - room.gap * (row.length - 1)) * (row[at]!.weight ?? 1)) / total - room.chrome;
}

/** A split as the rule above weighs it. */
interface Score {
  readonly short: number;
  readonly rows: number;
  /** The least (share − least width) over the declared charts; Infinity with none declared. */
  readonly slack: number;
}

/** Is `a` better than `b` by the rule: fewer short, then fewer rows, then a larger smallest slack. */
export function betterSplit(a: Score, b: Score): boolean {
  if (a.short !== b.short) return a.short < b.short;
  if (a.rows !== b.rows) return a.rows < b.rows;
  return a.slack > b.slack;
}

/** One row of the split: how many of its declared charts are short, and its smallest slack. */
function rowScore(row: readonly FlowCell[], room: FlowRoom): { short: number; slack: number } {
  let short = 0;
  let slack = Number.POSITIVE_INFINITY;
  row.forEach((c, i) => {
    if (c.minWidth === undefined) return;
    const spare = flowShare(row, i, room) - c.minWidth;
    if (spare < 0) short++;
    slack = Math.min(slack, spare);
  });
  return { short, slack };
}

/** A split weighed by the rule: its row lengths in order. */
export function scoreSplit(cells: readonly FlowCell[], lengths: readonly number[], room: FlowRoom): Score {
  let start = 0;
  let short = 0;
  let slack = Number.POSITIVE_INFINITY;
  for (const length of lengths) {
    const row = rowScore(cells.slice(start, start + length), room);
    short += row.short;
    slack = Math.min(slack, row.slack);
    start += length;
  }
  return { short, rows: lengths.length, slack };
}

/** The row lengths the flow band takes, by the rule above. */
export function flowRows(cells: readonly FlowCell[], room?: FlowRoom): number[] {
  const n = cells.length;
  if (n === 0) return [];
  if (room === undefined || room.width <= 0 || n > MAX_FLOW_CELLS) return [n];
  // best[k][i]: the best way to lay the first i charts on k rows (short, then smallest slack), and where its last row starts.
  // For a fixed row count, fewer short then a larger smallest slack is kept at every prefix: adding a row adds its short
  // and takes the least of the slacks, so a prefix that is worse can never make a better whole.
  type Cell = { readonly short: number; readonly slack: number; readonly from: number };
  const best: (Cell | undefined)[][] = [[{ short: 0, slack: Number.POSITIVE_INFINITY, from: -1 }]];
  let chosen: { rows: number; score: Score } | undefined;
  for (let k = 1; k <= n; k++) {
    const layer: (Cell | undefined)[] = [];
    for (let i = k; i <= n; i++) {
      let pick: Cell | undefined;
      // back to front, a strictly better split replaces: an exact tie keeps the latest start
      // the first row starts at the first chart; a later row after at least one chart a row above it
      for (let j = k === 1 ? 0 : i - 1; j >= k - 1; j--) {
        const head = best[k - 1]![j]!;
        const row = rowScore(cells.slice(j, i), room);
        const candidate = { short: head.short + row.short, slack: Math.min(head.slack, row.slack), from: j };
        if (pick === undefined || betterSplit({ ...candidate, rows: k }, { ...pick, rows: k })) pick = candidate;
      }
      layer[i] = pick;
    }
    best.push(layer);
    const whole = layer[n]!;
    const score = { short: whole.short, rows: k, slack: whole.slack };
    if (chosen === undefined || betterSplit(score, chosen.score)) chosen = { rows: k, score };
    // a split leaving no chart short: more rows can only be worse
    if (chosen.score.short === 0) break;
  }
  // walk the chosen split back from its last row
  const lengths: number[] = [];
  let end = n;
  for (let k = chosen!.rows; k >= 1; k--) {
    const from = best[k]![end]!.from;
    lengths.unshift(end - from);
    end = from;
  }
  return lengths;
}
