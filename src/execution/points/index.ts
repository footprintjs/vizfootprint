import { indexOnSnapshot, type PointIndex } from '../../interaction/pointIndex.js';
import { copy } from '../../interaction/coordinates.js';
import type { Point } from '../../interaction/search/bounds.js';
import { packTree, packSteps } from '../../interaction/search/pack.js';
import { automaticStrategy } from '../../interaction/search/choose.js';
import { validateTree } from './packed.js';
import type { Executor, RunOptions } from '../types.js';

/** Opt in for repeat queries. Queries are synchronous and local once this resolves. */
export async function preparePointIndex(
  points: readonly Point[],
  { executor, ...options }: RunOptions & { readonly executor: Executor },
): Promise<PointIndex> {
  options.signal?.throwIfAborted();
  const marks = Array.from(points, copy);
  const strategy = automaticStrategy(marks.length);
  const xy = new Float64Array(marks.length * 2);
  for (let i = 0; i < marks.length; i++) {
    xy[i * 2] = marks[i]!.x;
    xy[i * 2 + 1] = marks[i]!.y;
  }
  const packed = await executor.run(
    {
      kind: 'points',
      input: xy,
      size: marks.length,
      bytes: xy.byteLength,
      compute: () => packTree(marks, strategy),
      steps: () => packSteps(marks, strategy),
      transfer: [xy.buffer],
    },
    options,
  );
  options.signal?.throwIfAborted();
  validateTree(marks, packed);
  return indexOnSnapshot(marks, strategy, packed);
}
