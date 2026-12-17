// @vitest-environment node
import { expect, it } from 'vitest';
import { linearScale, pointerValue } from './linear.js';

it('round trips the whole reversed axis even when subtracting the domain bounds would overflow', () => {
  const scale = linearScale(-Number.MAX_VALUE, Number.MAX_VALUE, 120, 20);
  expect(pointerValue(scale, 120)).toBe(-Number.MAX_VALUE);
  expect(pointerValue(scale, 20)).toBe(Number.MAX_VALUE);
  expect(pointerValue(scale, scale(0))).toBe(0);
});
