// @vitest-environment node
import { expect, it } from 'vitest';
import { canvasMetrics, rowAtScroll, scrollForRow } from './metrics.js';
import { columnText } from './status.js';

it('keeps the last visible row reachable on a capped canvas', () => {
  const count = 1_000_000;
  const size = canvasMetrics(count, 28, 280, 10_000_000);
  expect(rowAtScroll(size.scrollMax, size) + size.visibleRows).toBe(count);
  expect(scrollForRow(count - size.visibleRows, size)).toBe(size.scrollMax);
});

it('shows a recorded zero and leaves an absent inherited column blank', () => {
  expect(columnText({ toString: 0 }, 'toString')).toBe('0');
  expect(columnText({}, 'toString')).toBe('');
});
