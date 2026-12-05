import { expect, it } from 'vitest';
import { linearScale } from './scales.js';
import { drawYTarget, withYTarget, yNumberFormat } from './yTarget.js';

it.each([
  [[20_000, 40_000], 30_000, '30k'],
  [[20_000, 40_000], 30_555, '30.555k'],
  [[20_000, 40_000], 32000.000000000004, '32000.000000000004'],
  [[20_000, 40_000], 32000.000000000007, '32000.000000000007'],
  [[0, 40_000], 5e-324, '5e-324'],
  [[0, 40_000], 1e-323, '1e-323'],
  [[0, 40_000], 1e-312, '1e-315k'],
  [[0, 2], 1, '1.0'],
  [[0, 2], 0, '0'],
  [[0, 2], 1.234, '1.234'],
  [[1e-7, 2e-7], 1.23456789e-7, '1.23456789e-7'],
] as const)('writes the value on %j using the fitted unit and sufficient precision', (span, value, expected) => {
  expect(yNumberFormat(span, linearScale(span[0], span[1], 300, 0), 4)(value)).toBe(expected);
});

it('keeps the exact off-tick value in the native logarithmic notation', () => {
  const format = yNumberFormat([0.0001, 100_000], Math.log, 4, 'log');
  expect([10_000, 12_345, 1.23456789, 0, -1].map(format)).toEqual(['1e+4', '1.2345e+4', '1.23456789', '0', '-1']);
});

it('grows an inferred scale only with endpoints placeable on that axis', () => {
  const band = { label: 'Range', range: [-4, 200] } as const;
  expect(withYTarget([1, 2], band, 'log')).toEqual([1, 200]);
  expect(withYTarget([0, 2], band, 'count')).toEqual([0, 200]);
  expect(withYTarget([0, 2], band)).toEqual([-4, 200]);
  const scale = linearScale(0, 2, 200, 0);
  const target = { label: 'Limit', value: 1 };
  expect(drawYTarget(target, [0, 2], scale, 0, 400, 4, undefined, v => String(v) + ' shared').words).toContain('Limit: 1 shared');
});
