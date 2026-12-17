// @vitest-environment node
import { expect, it } from 'vitest';
import { clausePredicate } from './clause.js';

it('does not apply a filter to a row from a table with no such column', () => {
  const match = clausePredicate('point', 'region', 'West');
  expect(match({ region: 'West' })).toBe(true);
  expect(match({ region: 'East' })).toBe(false);
  expect(match({ category: 'East' })).toBe(true);
});
