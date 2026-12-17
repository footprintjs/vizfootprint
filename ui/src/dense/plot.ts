import { createPointIndex, type Point, type SearchBox } from 'vizfootprint/interaction';
import { sample } from './sample.js';

export interface DenseRow {
  readonly id: string;
  readonly x: number;
  readonly y: number | null;
}
export type DenseSampling = 'none' | 'minmax' | 'lttb';
export interface DenseOptions {
  readonly width: number;
  readonly height: number;
  readonly kind: 'line' | 'scatter';
  readonly sampling?: DenseSampling;
  /** Target across all runs. Retaining gaps and endpoints takes priority. */
  readonly budget?: number;
}
export interface DenseMark extends Point {
  readonly id: string;
}
export interface DenseSummary {
  readonly version: number;
  readonly input: number;
  readonly drawn: number;
  readonly gaps: number;
  readonly runs: number;
  readonly sampling: DenseSampling;
  readonly budget: number;
  readonly maxBucket: number;
}
export interface DensePlot {
  readonly kind: DenseOptions['kind'];
  readonly width: number;
  readonly height: number;
  readonly summary: DenseSummary;
  readonly xDomain?: readonly number[];
  readonly yDomain?: readonly number[];
  /** Projected centers. Starts contains the first displayed index of each run. */
  readonly points: readonly DenseMark[];
  readonly starts: readonly number[];
  mark(id: string): DenseMark | undefined;
  /** One exact row, or every row in a retained mark's source bucket. */
  detail(id: string): readonly DenseRow[];
  /** Indices refer only to the drawn picture. Preserve coincident IDs. */
  nearest(point: Point, maxDistance?: number): readonly string[];
  box(bounds: SearchBox): readonly string[];
}

function unit(value: number, lo: number, hi: number) {
  if (lo === hi) return 0.5;
  if (!Number.isFinite(hi - lo)) return (value / 2 - lo / 2) / (hi / 2 - lo / 2);
  return (value - lo) / (hi - lo);
}

/** One projection, one pick index and one description for a single source version. */
export function prepareDensePlot(
  { rows, version }: { readonly rows: readonly DenseRow[]; readonly version: number },
  { width, height, kind, sampling = 'none', budget = width }: DenseOptions,
): DensePlot {
  if (![width, height].every(n => Number.isSafeInteger(n) && n >= 16 && n <= 8192)) {
    throw new RangeError('Expected integer drawing dimensions between 16 and 8192');
  }
  if (!Number.isSafeInteger(version) || version < 0 || !Number.isSafeInteger(budget) || budget < 1) {
    throw new RangeError('Invalid snapshot version or sample budget');
  }
  if (!['none', 'minmax', 'lttb'].includes(sampling) ||
      (kind !== 'line' && !(kind === 'scatter' && sampling === 'none'))) {
    throw new TypeError('Expected line sampling or exact scatter');
  }

  const source = new Map<string, DenseRow>();
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity, gaps = 0;
  for (const { id, x, y } of rows) {
    if (typeof id !== 'string' || !id || source.has(id)) throw new TypeError('Expected unique nonempty string ids');
    if (!Number.isFinite(x) || (y !== null && typeof y !== 'number')) throw new TypeError('Invalid dense coordinates');
    source.set(id, Object.freeze({ id, x, y }));
    left = Math.min(left, x);
    right = Math.max(right, x);
    if (y === null || !Number.isFinite(y)) gaps++;
    else {
      low = Math.min(low, y);
      high = Math.max(high, y);
    }
  }
  const ordered = Array.from(source.values());
  if (kind === 'line') ordered.sort((a, b) => a.x - b.x);
  const runs: DenseMark[][] = [];
  let run: DenseMark[] | undefined;
  for (const { id, x, y } of ordered) {
    if (y === null || !Number.isFinite(y)) {
      if (kind === 'line') run = undefined;
      continue;
    }
    if (!run) runs.push(run = []);
    run.push(Object.freeze({
      id,
      x: 6 + (width - 12) * unit(x, left, right),
      y: height - 6 - (height - 12) * unit(y, low, high),
    }));
  }

  const points: DenseMark[] = [], starts: number[] = [];
  const byId = new Map<string, DenseMark>();
  const grouped = new Map<string, readonly DenseRow[]>();
  let maxBucket = 0;
  sample(runs, sampling, budget, mark => source.get(mark.id)!.y!, run => {
    starts.push(points.length);
    return (i, start, end) => {
      const mark = run[i]!;
      points.push(mark);
      byId.set(mark.id, mark);
      maxBucket = Math.max(maxBucket, end - start);
      if (end - start > 1) {
        grouped.set(mark.id, Object.freeze(run.slice(start, end).map(p => source.get(p.id)!)));
      }
    };
  });
  const index = createPointIndex(points);
  const idAt = (i: number) => points[i]!.id;
  const plot: DensePlot = {
    kind, width, height,
    summary: Object.freeze({ version, sampling, budget, gaps, input: rows.length, drawn: points.length, runs: starts.length, maxBucket }),
    xDomain: left <= right ? Object.freeze([left, right]) : undefined,
    yDomain: low <= high ? Object.freeze([low, high]) : undefined,
    points: Object.freeze(points), starts: Object.freeze(starts),
    mark: id => byId.get(id),
    detail: id => grouped.get(id) ?? (byId.has(id) ? [source.get(id)!] : []),
    nearest: (point, maxDistance) => index.nearest(point, { maxDistance }).map(idAt),
    box: bounds => index.box(bounds).map(idAt),
  };
  return Object.freeze(plot);
}
