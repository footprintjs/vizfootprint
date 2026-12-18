import type { Point, SearchBox } from '../interaction/index.js';
import { indexOnSnapshot } from '../interaction/pointIndex.js';
import { coordinate } from '../interaction/coordinates.js';
import { capture, observation, type DenseRow, type DenseSnapshot, type DenseSource, type DenseView, type Reading } from './data.js';
import { checkDenseGeometry, defaultDenseBudget, projectDense, type DenseGeometry as Geometry } from '../execution/dense/index.js';

export type DenseSampling = Geometry['sampling'];
export interface DenseOptions {
  readonly width: number;
  readonly height: number;
  readonly kind: 'line' | 'scatter';
  readonly sampling?: DenseSampling;
  /** Positive integer target across runs. Gaps and endpoints take priority.
   * 'm4-pixel' derives its own target from width and ignores any valid override.
   * Use 'bucket-envelope' (legacy name 'm4') to set the target independently. */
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

export function geometry({ width, height, kind, sampling = 'none', budget = defaultDenseBudget(width, sampling), xRange }: DenseOptions): Geometry {
  const left = xRange?.[0], right = xRange?.[1];
  if (xRange !== undefined && (!Array.isArray(xRange) || xRange.length !== 2 || left === undefined)) {
    throw new RangeError('Expected inclusive finite x bounds for a line');
  }
  return checkDenseGeometry({ width, height, kind, sampling, budget, left, right });
}

export interface Bucket {
  readonly start: number;
  readonly end: number;
  readonly run: readonly Reading[];
  rows?: readonly DenseRow[];
}

function project(data: DenseSource, view: DenseView, options: Geometry): DensePlot {
  return assemble(data, view, options, (startRun, add) => {
    projectDense(view, options, run => {
      startRun();
      let bucket: Bucket | undefined;
      return (row, x, y, start, end) => {
        if (end - start === 1) return add(row, x, y);
        if (bucket?.start !== start) bucket = { run, start, end };
        add(row, x, y, bucket);
      };
    });
  });
}

type Add = (row: Reading, x: number, y: number, bucket?: Bucket) => void;

/** Keep mark identity, exact detail and the synchronous query index local to this picture. */
export function assemble(
  { source, version }: DenseSource,
  { input, gaps, xDomain, yDomain }: Omit<DenseView, 'runs'>,
  { width, height, kind, sampling, budget }: Geometry,
  populate: (startRun: () => void, add: Add) => void,
): DensePlot {
  const points: DenseMark[] = [], starts: number[] = [];
  // A zoom or reduction should allocate by visible mark count. Full pictures
  // can use one packed ordinal per source row instead of a second hash table.
  const sparse = input < source.size || (sampling !== 'none' && budget < input);
  const positions = sparse ? new Map<number, number>() : new Uint32Array(source.size);
  const position = (i: number) => positions instanceof Map ? positions.get(i) : positions[i];
  const groups = new Map<string, Bucket>();
  let maxBucket = 0;
  populate(() => starts.push(points.length), ({ ordinal, id }, x, y, bucket) => {
    const at = points.push(Object.freeze({ id, x: coordinate(x), y: coordinate(y) }));
    if (positions instanceof Map) positions.set(ordinal, at);
    else positions[ordinal] = at; // one-based, zero means absent
    maxBucket = Math.max(maxBucket, bucket ? bucket.end - bucket.start : 1);
    if (bucket) groups.set(id, bucket);
  });
  // These validated, frozen centers already are the detached picture. Reuse them on every query.
  const index = indexOnSnapshot(Object.freeze(points), 'auto');
  const idAt = (i: number) => points[i]!.id;
  const plot: DensePlot = {
    kind, width, height,
    summary: Object.freeze({ version, sampling, budget, gaps, input, drawn: points.length, runs: starts.length, maxBucket }),
    xDomain, yDomain, points, starts: Object.freeze(starts),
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
