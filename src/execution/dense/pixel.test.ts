import { expect, it } from 'vitest';
import { defaultDenseBudget, runDense, type DenseGeometry } from './index.js';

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
  expect(() => runDense({ xy, options: { ...options, budget: defaultDenseBudget(640, 'm4') } })).toThrow(/m4-pixel/);
});
