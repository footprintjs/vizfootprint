import type { Executor, RunOptions } from '../execution/index.js';
import { runDense, denseSteps, type DenseGeometry, type DenseResult } from '../execution/dense/index.js';
import { capture, type DenseSnapshot, type DenseSource } from './data.js';
import { assemble, geometry, type Bucket, type DenseOptions, type DensePlot } from './plot.js';

export interface DenseExecution extends RunOptions {
  readonly executor: Executor;
}

/** Capture once, before yielding. Only a disposable coordinate buffer leaves this thread. */
export async function prepareDensePlotAsync(
  snapshot: DenseSnapshot, options: DenseOptions, { executor, key, signal }: DenseExecution,
): Promise<DensePlot> {
  signal?.throwIfAborted();
  const settings = geometry(options);
  const data = capture(snapshot);
  const xy = new Float64Array(2 * data.input.length);
  for (const { x, y, ordinal } of data.input) {
    xy[2 * ordinal] = x;
    xy[2 * ordinal + 1] = y ?? NaN;
  }
  const result = await executor.run({
    kind: 'dense', input: { xy, options: settings }, compute: runDense, steps: denseSteps,
    ...(settings.kind === 'line' && data.ordered && { cost: 'linear' as const }),
    size: data.input.length, bytes: xy.byteLength, transfer: [xy.buffer],
  }, { key, signal });
  signal?.throwIfAborted();
  return restore(data, settings, result);
}

function check(ok: boolean) {
  if (!ok) throw new TypeError('Invalid dense projection result');
}

function domain(pair: readonly number[] | undefined) {
  if (pair === undefined) return;
  check(pair.length === 2 && pair.every(Number.isFinite) && pair[0]! <= pair[1]!);
  return Object.freeze([pair[0]!, pair[1]!]);
}

// An executor returns positions, never IDs. Resolve only against this detached
// source and do not retain a mutable result buffer in the published picture.
function restore(data: DenseSource, settings: DenseGeometry, result: DenseResult) {
  const { xy, ordinals, starts, buckets, members, input, gaps } = result;
  check(Number.isSafeInteger(input) && input >= 0 && input <= data.input.length &&
    Number.isSafeInteger(gaps) && gaps >= 0 && gaps <= input);
  check(ordinals.length <= input - gaps && xy.length === 2 * ordinals.length &&
    members.length <= input - gaps && buckets.length % 3 === 0);
  const lookup = (i: number) => {
    const row = data.input[i];
    check(Number.isFinite(row?.y));
    return row!;
  };
  const run = Array.from(members, lookup);
  const meta = { input, gaps, xDomain: domain(result.xDomain), yDomain: domain(result.yDomain) };
  return assemble(data, meta, settings, (startRun, add) => {
    let boundary = 0, next = 0;
    let bucket: Bucket | undefined;
    for (let i = 0; i < ordinals.length; i++) {
      if (starts[boundary] === i) {
        startRun();
        boundary++;
      }
      const row = lookup(ordinals[i]!);
      const x = xy[2 * i]!, y = xy[2 * i + 1]!;
      check(boundary > 0 && Number.isFinite(x) && Number.isFinite(y));
      if (buckets[next] === i) {
        const start = buckets[next + 1]!, end = start + buckets[next + 2]!;
        check(end <= run.length && end > start + 1);
        if (bucket?.start !== start) bucket = { run, start, end };
        add(row, x, y, bucket);
        next += 3;
      } else add(row, x, y);
    }
    check(boundary === starts.length && next === buckets.length);
  });
}
