import { createPointIndex, type Point, type SearchBox } from 'vizfootprint/interaction';
import { capture, observation, type DenseSnapshot, type DenseSource, type DenseView, type Reading } from './data.js';
import { sample, unit, type Projection } from './sample.js';

export interface DenseRow {
  readonly id: string;
  readonly x: number;
  readonly y: number | null;
}
export type DenseSampling = 'none' | 'minmax' | 'lttb' | 'm4';
export interface DenseOptions {
  readonly width: number;
  readonly height: number;
  readonly kind: 'line' | 'scatter';
  readonly sampling?: DenseSampling;
  /** Target across all runs. Retaining gaps and endpoints takes priority. */
  readonly budget?: number;
  /** Inclusive line window. Counts, y extent and run sampling use only rows inside it. */
  readonly xRange?: readonly [number, number];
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

export interface DenseData {
  readonly version: number;
  /** Exact detached source values, including gaps and rows outside the current picture. */
  row(id: string): DenseRow | undefined;
  /** Reuse the latest plot, including its pick index, while the geometry is unchanged. */
  plot(options: DenseOptions): DensePlot;
}

function geometry({ width, height, kind, sampling = 'none', budget = width, xRange }: DenseOptions) {
  if (![width, height].every(n => Number.isSafeInteger(n) && n >= 16 && n <= 8192)) {
    throw new RangeError('Expected integer drawing dimensions between 16 and 8192');
  }
  if (!Number.isSafeInteger(budget) || budget < 1) throw new RangeError('Invalid sample budget');
  if (!['none', 'minmax', 'lttb', 'm4'].includes(sampling) ||
      (kind !== 'line' && !(kind === 'scatter' && sampling === 'none'))) {
    throw new TypeError('Expected line sampling or exact scatter');
  }
  const left = xRange?.[0], right = xRange?.[1];
  if (xRange !== undefined && (kind !== 'line' || !Array.isArray(xRange) || xRange.length !== 2 ||
    !Number.isFinite(left) || !Number.isFinite(right) || left! > right!)) {
    throw new RangeError('Expected inclusive finite x bounds for a line');
  }
  return { width, height, kind, sampling, budget, left, right };
}

type Geometry = ReturnType<typeof geometry>;
interface Bucket {
  run: readonly Reading[];
  start: number;
  end: number;
  rows?: readonly DenseRow[];
}

function project({ source, version }: DenseSource, { input, gaps, runs, xDomain, yDomain }: DenseView,
  { width, height, kind, sampling, budget }: Geometry): DensePlot {
  const [left, right] = xDomain ?? [], [low, high] = yDomain ?? [];
  const scale: Projection = {
    x: value => 6 + (width - 12) * unit(value, left!, right!),
    y: value => height - 6 - (height - 12) * unit(value, low!, high!),
  };
  const points: DenseMark[] = [], starts: number[] = [];
  // A zoom or reduction should allocate by visible mark count. Full pictures
  // can use one packed ordinal per source row instead of a second hash table.
  const sparse = input < source.size || (sampling !== 'none' && budget < input);
  const positions = sparse ? new Map<number, number>() : new Uint32Array(source.size);
  const position = (i: number) => positions instanceof Map ? positions.get(i) : positions[i];
  const groups = new Map<string, Bucket>();
  let maxBucket = 0;
  sample(runs, sampling, budget, scale, run => {
    starts.push(points.length);
    let bucket: Bucket | undefined;
    return (i, start, end) => {
      const { id, x, y, ordinal } = run[i]!;
      const at = points.push(Object.freeze({ id, x: scale.x(x), y: scale.y(y!) }));
      if (positions instanceof Map) positions.set(ordinal, at);
      else positions[ordinal] = at; // one-based, zero means absent
      maxBucket = Math.max(maxBucket, end - start);
      if (end - start > 1) {
        if (bucket?.start !== start) bucket = { run, start, end };
        groups.set(id, bucket);
      }
    };
  });
  const index = createPointIndex(points);
  const idAt = (i: number) => points[i]!.id;
  const plot: DensePlot = {
    kind, width, height,
    summary: Object.freeze({ version, sampling, budget, gaps, input, drawn: points.length, runs: starts.length, maxBucket }),
    xDomain, yDomain, points: Object.freeze(points), starts: Object.freeze(starts),
    mark(id) {
      const row = source.get(id);
      const at = row && position(row.ordinal);
      return at ? points[at - 1] : undefined;
    },
    detail(id) {
      const row = source.get(id);
      if (!row || !position(row.ordinal)) return [];
      const group = groups.get(id);
      if (!group) return [observation(row)];
      return group.rows ??= Object.freeze(group.run.slice(group.start, group.end).map(observation));
    },
    nearest: (point, maxDistance) => index.nearest(point, { maxDistance }).map(idAt),
    box: bounds => index.box(bounds).map(idAt),
  };
  return Object.freeze(plot);
}

/** Detach and validate one snapshot. Retain only its latest window and plot.
 * A different snapshot always gets a fresh handle, even at the same version. */
export function prepareDenseData(snapshot: DenseSnapshot): DenseData {
  const data = capture(snapshot);
  let last: { options: Geometry; view: DenseView; plot: DensePlot } | undefined;
  const prepared: DenseData = {
    version: data.version,
    row(id) {
      const row = data.source.get(id);
      return row && observation(row);
    },
    plot(settings) {
      const options = geometry(settings);
      const { kind, left, right, sampling, budget, width, height } = options;
      const prev = last?.options;
      const sameView = prev && prev.kind === kind && prev.left === left && prev.right === right;
      if (sameView && prev.sampling === sampling && prev.budget === budget &&
          prev.width === width && prev.height === height) return last!.plot;
      const view = sameView ? last!.view : data.view(kind, left, right);
      const plot = project(data, view, options);
      last = { options, view, plot };
      return plot;
    },
  };
  return Object.freeze(prepared);
}

/** One-shot preparation. Use prepareDenseData to reuse the same source across plots. */
export function prepareDensePlot(snapshot: DenseSnapshot, options: DenseOptions): DensePlot {
  const settings = geometry(options);
  const data = capture(snapshot);
  return project(data, data.view(settings.kind, settings.left, settings.right), settings);
}
