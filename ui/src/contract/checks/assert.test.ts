// @vitest-environment node
import { expect, it } from 'vitest';
import { check, StepFailed } from './assert.js';

it('retains a known refusal as a typed conformance failure with its own reason', () => {
  const refused = () => check(false, 'completed', 'frame declined the layer');
  expect(refused).toThrow(StepFailed);
  expect(refused).toThrow('frame declined the layer');
});
