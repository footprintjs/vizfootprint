import { expect, it } from 'vitest';
import { defaultDenseBudget, denseSteps, denseViews, projectDense, runDense, type DenseGeometry } from './index.js';

it('separates runs when a wide window projects every source x into one column', () => {
  const options: DenseGeometry = {
    kind: 'line', width: 640, height: 60, sampling: 'm4-pixel', budget: defaultDenseBudget(640, 'm4-pixel'),
    left: -Number.MAX_VALUE, right: Number.MAX_VALUE,
  };
  const xy = new Float64Array([
    0, 0, 1, 1, 2, 9, 3, -3, 4, 4, 5, NaN, 6, 1, 7, 1, 8, 1,
  ]);
  const plot = runDense({ xy, options });
  expect([...plot.ordinals]).toEqual([0, 2, 3, 4, 6, 8]);
  expect([...plot.starts]).toEqual([0, 4]);
  expect([...plot.members]).toEqual([0, 1, 2, 3, 4, 6, 7, 8]);
  expect(runDense({ xy, options: { ...options, budget: defaultDenseBudget(640, 'm4') } })).toEqual(plot);
  expect(runDense({ xy, options: { ...options, budget: 1 } })).toEqual(plot);
});

it('fixes geometry for the lifetime of a sliced plot even if the host resizes mid-job', () => {
  const options = { kind: 'line' as const, width: 16, height: 48, sampling: 'm4-pixel' as const, budget: 16 };
  const xy = Float64Array.from({ length: 100 }, (_, i) => i % 2 ? 1 : i / 2);
  const expected = runDense({ xy, options });
  const job = denseSteps({ xy, options });
  let step = job.next();
  expect(step.done).toBe(false);
  options.width = 64;
  while (!step.done) step = job.next();
  expect(step.value).toEqual(expected);
  expect(step.value.ordinals.at(-1)).toBe(49);
});

it('refuses line-only sampling in direct scatter projection before calling the consumer', () => {
  const view = denseViews([{ x: 1, y: 3, ordinal: 0 }], true)('scatter');
  const geometry: DenseGeometry = { kind: 'scatter', width: 16, height: 60, sampling: 'm4-pixel', budget: 16 };
  expect(() => projectDense(view, geometry, () => { throw new Error('unexpected projection'); })).toThrow(/exact scatter/);
});
