// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { MAX_SCREEN_ROWS } from '../../locate.js';
import { intervalFrame } from './screen.js';

it('separates equal endpoints and refuses overflow before allocating mark rows', () => {
  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  const interval = { x: 'A', low: 4, high: 4, lower: document.createElementNS(ns, 'path'), upper: document.createElementNS(ns, 'path') };
  expect(intervalFrame(g, [interval], 2)).toEqual({ element: g, omitted: 2, marks: [
    { label: 'A · lower bound', measure: 4, key: '"A"/low', element: interval.lower, outline: 'none', plain: true },
    { label: 'A · upper bound', measure: 4, key: '"A"/high', element: interval.upper, outline: 'none', plain: true },
  ] });
  const filled = Array(MAX_SCREEN_ROWS / 2).fill(interval);
  expect(intervalFrame(g, filled, 0).marks).toHaveLength(MAX_SCREEN_ROWS);
  expect(intervalFrame(g, [...filled, interval], 0).marks).toBe('context_too_large');
});
