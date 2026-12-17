import { createPointIndex, type PointSearchStrategy } from 'vizfootprint/interaction';
import { type Comparison, read, strategies } from './query.ts';

export function samePositions(expected: readonly number[], actual: readonly number[]) {
  return actual.length === expected.length && expected.every((id, i) => id === actual[i]);
}

function time({ points, pick, expected }: Comparison, strategy: PointSearchStrategy) {
  const start = performance.now();
  const index = createPointIndex(points, { strategy });
  const first = read(index, points, pick);
  const initial = performance.now() - start;
  if (!samePositions(expected, first)) return;

  // Batch short calls for coarse browser clocks. Keep at most 100,000 positions
  // per batch, and check every response after stopping the clock.
  const maxResults = Math.floor(100_000 / Math.max(1, first.length));
  const maxLoops = 'tool' in pick && pick.tool === 'lasso'
    ? Math.floor(2_000_000 / (points.length * pick.path.length)) : 64;
  const batch = Math.max(1, Math.min(64, maxResults, maxLoops));
  const samples: number[] = [];
  for (let run = 0; run < 5; run++) {
    const answers: (readonly number[])[] = [];
    const began = performance.now();
    for (let i = 0; i < batch; i++) answers.push(read(index, points, pick));
    samples.push((performance.now() - began) / batch);
    if (answers.some(ids => !samePositions(expected, ids))) return;
  }
  return { strategy, used: index.lastStrategy, initial, median: samples.sort((a, b) => a - b)[2]!, batch };
}

export function compare(request: Comparison) {
  const rows = [];
  for (const strategy of Object.keys(strategies) as PointSearchStrategy[]) {
    const result = time(request, strategy);
    if (!result) return null;
    rows.push(result);
  }
  return rows;
}
