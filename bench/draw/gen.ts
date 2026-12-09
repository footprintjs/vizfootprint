/**
 * DRAW BENCH — THE SEEDED DATA. The bench owns its data.
 *
 * A bench number is only quotable if the input that produced it can be produced
 * again, so every row comes out of one `mulberry32` stream seeded by the caller:
 * the same seed and size give the same rows on any machine. Like
 * `bench/step0/gen.ts` and `bench/layout/gen.ts`, the bench carries its own copy
 * of the generator rather than importing the library's, so a change in the
 * library cannot move the bench's data under a published number.
 *
 * Four shapes, one per chart the bench draws:
 *   - `scatterData`  — one datum per row for `VizScatter` (`id`, `x`, `y`,
 *     `category`, the source `row` the selection dims by, and `rowIds` for hover);
 *   - `lineData`     — one point per row on a run of numbers for `VizLine`
 *     (`at` = the row's index, so every row is its own x and the chart draws one
 *     vertex and one dot per row);
 *   - `seriesData`   — the same count of points as MANY SHORT series for
 *     `VizLine` (row `i` is point `floor(i / series)` of series `i % series`): the
 *     shape a chart that draws series by series is slowest at, which one long
 *     series never shows;
 *   - `histogramData` — the same x values binned into equal-width buckets, each
 *     bucket listing its rows' ids (`VizHistogram` takes ready bins; the counting
 *     rule is the library's `equalWidthBins` rule, right-open with the last
 *     bucket closed, and `draw.test.ts` checks the two agree).
 *
 * Pure: no DOM, no clock. The page entry calls it before any timer starts.
 */

/** mulberry32 — the same public-domain generator `bench/layout/gen.ts` carries. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A standard normal draw (Box–Muller), from two uniform draws of the stream. */
function normal(rnd: () => number): number {
  // 1 - u keeps the logarithm's argument in (0, 1]
  const u = 1 - rnd();
  const v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** The categories a scatter row carries — four, so a category is a real column and not a constant. */
export const CATEGORIES = ['north', 'south', 'east', 'west'] as const;

/** The row id of the row at `index` — one spelling for every shape, so a hover names the same row everywhere. */
export function rowId(index: number): string {
  return `r${String(index)}`;
}

/** A type, not an interface: a type alias fits the charts' `RenderRow` (a string-keyed record) as it is. */
export type SourceRow = {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly category: string;
};

export interface ScatterPoint {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly category: string;
  readonly row: SourceRow;
  readonly rowIds: readonly string[];
}

/**
 * `n` scatter rows: x from four normal clusters, y a noisy linear function of x,
 * so the cloud has shape (a picture with clusters and a trend), not a uniform square.
 */
export function scatterData(n: number, seed: number): ScatterPoint[] {
  const rnd = mulberry32(seed);
  const out: ScatterPoint[] = new Array<ScatterPoint>(n);
  for (let i = 0; i < n; i++) {
    const c = Math.floor(rnd() * CATEGORIES.length);
    const x = 20 + c * 20 + normal(rnd) * 6;
    const y = 0.8 * x + normal(rnd) * 10;
    const id = rowId(i);
    const row: SourceRow = { id, x, y, category: CATEGORIES[c]! };
    out[i] = { id, x, y, category: row.category, row, rowIds: [id] };
  }
  return out;
}

export interface LineDatum {
  readonly at: number;
  readonly value: number;
  readonly rowIds: readonly string[];
}

/** `n` points of one series on a run of numbers: `at` = the row index, `value` a seeded random walk. */
export function lineData(n: number, seed: number): LineDatum[] {
  const rnd = mulberry32(seed);
  const out: LineDatum[] = new Array<LineDatum>(n);
  let value = 100;
  for (let i = 0; i < n; i++) {
    value += normal(rnd);
    out[i] = { at: i, value, rowIds: [rowId(i)] };
  }
  return out;
}

export interface SeriesDatum {
  readonly at: number;
  readonly value: number;
  readonly series: string;
  readonly rowIds: readonly string[];
}

/** The name of the series at `index`. */
export function seriesName(index: number): string {
  return `s${String(index)}`;
}

/**
 * `n` points dealt over `series` series, a point each in turn: row `i` is point
 * `floor(i / series)` of series `i % series`, each series its own seeded random walk.
 */
export function seriesData(n: number, seed: number, series: number): SeriesDatum[] {
  if (!Number.isInteger(series) || series < 1) throw new RangeError(`series must be a whole number from 1 up, not ${String(series)}`);
  const rnd = mulberry32(seed);
  const values = new Array<number>(series).fill(100);
  const out: SeriesDatum[] = new Array<SeriesDatum>(n);
  for (let i = 0; i < n; i++) {
    const s = i % series;
    values[s]! += normal(rnd);
    out[i] = { at: Math.floor(i / series), value: values[s]!, series: seriesName(s), rowIds: [rowId(i)] };
  }
  return out;
}

export interface HistogramBin {
  readonly x0: number;
  readonly x1: number;
  readonly count: number;
  readonly rowIds: readonly string[];
}

/**
 * The scatter's x values in `buckets` equal-width buckets, each listing its rows' ids
 * in row order. The library's counting rule: right-open buckets, the maximum folded
 * into the last (closed) bucket, whose upper edge is exactly the maximum.
 */
export function histogramData(n: number, seed: number, buckets: number): HistogramBin[] {
  return binned(scatterData(n, seed), buckets);
}

/** Bin scatter points by x — exported apart from the generator so the one-value arm can be checked directly. */
export function binned(points: readonly ScatterPoint[], buckets: number): HistogramBin[] {
  if (!Number.isInteger(buckets) || buckets < 1) throw new RangeError(`buckets must be a whole number from 1 up, not ${String(buckets)}`);
  if (points.length === 0) return [];
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of points) {
    if (p.x < lo) lo = p.x;
    if (p.x > hi) hi = p.x;
  }
  const span = hi - lo;
  // one value everywhere: the library's rule is ONE bucket from it to itself
  if (span === 0) return [{ x0: lo, x1: hi, count: points.length, rowIds: points.map((p) => p.id) }];
  const ids: string[][] = Array.from({ length: buckets }, () => []);
  for (const p of points) {
    const at = Math.min(buckets - 1, Math.floor(((p.x - lo) / span) * buckets));
    ids[at]!.push(p.id);
  }
  return ids.map((rows, i) => ({
    x0: lo + (span * i) / buckets,
    x1: i === buckets - 1 ? hi : lo + (span * (i + 1)) / buckets,
    count: rows.length,
    rowIds: rows,
  }));
}
