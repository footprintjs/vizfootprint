import { expect, it } from 'vitest';
import { createBoundsCandidates } from './boxes.js';

function tile(left: number, top: number, right = left + 1, bottom = top + 1) {
  return { bounds: { left, top, right, bottom } };
}

it('returns all shared-edge candidates in drawing order, including the outer corner', () => {
  const entries = Array.from({ length: 16 }, (_, i) => tile(i % 4, Math.floor(i / 4)));
  const query = createBoundsCandidates(entries)!;
  expect(query({ x: 2, y: 2 })).toEqual([entries[5], entries[6], entries[9], entries[10]]);
  expect(query({ x: 4, y: 4 })).toEqual([entries[10], entries[11], entries[14], entries[15]]);
  expect(query({ x: 4.01, y: 4 })).toEqual([]);
});

it('returns an empty list in a gap between occupied cells', () => {
  const query = createBoundsCandidates([tile(0, 0), tile(9, 9), tile(9, 0), tile(9, 9)])!;
  expect(query({ x: 1, y: 8 })).toEqual([]);
});

it('requests a scan for degenerate, crowded or over-budget grids', () => {
  expect(createBoundsCandidates([])).toBeUndefined();
  expect(createBoundsCandidates([tile(0, 0, 0, 1)])).toBeUndefined();
  expect(createBoundsCandidates(Array(20).fill(tile(0, 0)))).toBeUndefined();
  const wide = Array(9).fill(tile(0, 0, 100, 100));
  const small = Array.from({ length: 91 }, (_, i) => tile(i, i));
  expect(createBoundsCandidates([...wide, ...small])).toBeUndefined();
});
