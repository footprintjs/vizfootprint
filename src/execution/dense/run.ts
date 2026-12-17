import { BLOCK, sortLine } from './order.js';
import { defaultDenseBudget, denseViews, projectDense, type DenseGeometry, type DenseReading } from './view.js';

export interface DenseInput {
  /** Interleaved x,y pairs in source order. Nonfinite y values represent gaps. */
  readonly xy: Float64Array;
  readonly options: DenseGeometry;
}

export interface DenseResult {
  readonly input: number;
  readonly gaps: number;
  readonly xDomain?: readonly number[];
  readonly yDomain?: readonly number[];
  /** Projected x,y pairs, original positions and the first mark of each run. */
  readonly xy: Float64Array;
  readonly ordinals: Uint32Array;
  readonly starts: Uint32Array;
  /** Triples of mark position, member offset and length for non-singleton buckets.
   * All retained marks in the same bucket share the same slice of members. */
  readonly buckets: Uint32Array;
  readonly members: Uint32Array;
}

export function checkDenseGeometry({ width, height, kind, budget, sampling, left, right }: DenseGeometry) {
  if (![width, height].every(n => Number.isSafeInteger(n) && n >= 16 && n <= 8192)) {
    throw new RangeError('Expected integer drawing dimensions between 16 and 8192');
  }
  if (!Number.isSafeInteger(budget) || budget < 1) throw new RangeError('Invalid sample budget');
  if (!['none', 'minmax', 'lttb', 'm4', 'm4-pixel'].includes(sampling) ||
      (kind !== 'line' && !(kind === 'scatter' && sampling === 'none'))) {
    throw new TypeError('Expected line sampling or exact scatter');
  }
  if (sampling === 'm4-pixel' && budget !== defaultDenseBudget(width, sampling)) {
    throw new RangeError('Omit budget for m4-pixel or use m4 for a custom target');
  }
  if ((left !== undefined || right !== undefined) && (kind !== 'line' ||
    !Number.isFinite(left) || !Number.isFinite(right) || left! > right!)) {
    throw new RangeError('Expected inclusive finite x bounds for a line');
  }
}

/** CPU-only entry for a worker or an inline executor. No identifying fields cross the boundary. */
export function runDense(input: DenseInput): DenseResult {
  const steps = prepare(input, false);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** Cooperative alternative for an executor that pauses between generator steps. */
export function denseSteps(input: DenseInput): Generator<void, DenseResult, void> {
  return prepare(input, true);
}

function* prepare({ xy, options }: DenseInput, sliced: boolean): Generator<void, DenseResult, void> {
  checkDenseGeometry(options);
  if (!(xy instanceof Float64Array) || xy.length % 2) throw new TypeError('Expected pairs of dense coordinates');
  let rows: DenseReading[] = [];
  let ordered = true, previous = -Infinity;
  for (let i = 0; i < xy.length; i += 2) {
    const x = xy[i]!;
    if (!Number.isFinite(x)) throw new TypeError('Invalid dense coordinates');
    if (x < previous) ordered = false;
    previous = x;
    rows.push({ x, y: xy[i + 1]!, ordinal: rows.length });
    if (sliced && rows.length % BLOCK === 0 && i + 2 < xy.length) yield;
  }
  yield;
  const { kind, left, right } = options;
  if (sliced && kind === 'line' && !ordered) {
    rows = yield* sortLine(rows);
    ordered = true;
    yield;
  }
  const view = denseViews(rows, ordered)(kind, left, right);
  yield;
  const { input, gaps, xDomain, yDomain } = view;
  const starts: number[] = [], buckets: number[] = [], members: number[] = [];
  // Each retained bucket either advances to a new drawing column or starts
  // another sorted run. Each gap can therefore cost four extra positions.
  const runCount = view.runs.length;
  const target = options.sampling === 'm4-pixel'
    ? options.budget + 4 * Math.max(0, runCount - 1)
    : Math.max(options.budget, 4 * runCount);
  const capacity = options.sampling === 'none' ? input - gaps : Math.min(input - gaps, target);
  const centers = new Float64Array(2 * capacity), ordinals = new Uint32Array(capacity);
  let count = 0;
  projectDense(view, options, run => {
    starts.push(count);
    let from = -1, offset = 0;
    return (row, x, y, start, end) => {
      if (end - start > 1) {
        if (from !== start) {
          from = start;
          offset = members.length;
          for (let i = start; i < end; i++) members.push(run[i]!.ordinal);
        }
        buckets.push(count, offset, end - start);
      }
      centers[2 * count] = x;
      centers[2 * count + 1] = y;
      ordinals[count++] = row.ordinal;
    };
  });
  yield;
  return {
    input, gaps, xDomain, yDomain, xy: centers.subarray(0, 2 * count), ordinals: ordinals.subarray(0, count),
    starts: Uint32Array.from(starts), buckets: Uint32Array.from(buckets), members: Uint32Array.from(members),
  };
}
