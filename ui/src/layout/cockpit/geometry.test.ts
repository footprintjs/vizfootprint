// @vitest-environment node
import { expect, it } from 'vitest';
import { orderCharts, reorderIds } from './geometry.js';

it('replays an old drag without losing new charts or recreating removed cells', () => {
  const saved = reorderIds(['a', 'b', 'old'], 'b', 'a');
  const cells = ['a', 'b', 'new'].map(id => ({ id, render: () => null }));
  const ordered = orderCharts(cells, saved);
  expect(ordered.map(cell => cell.id)).toEqual(['b', 'a', 'new']);
  expect(ordered[0]).toBe(cells[1]);
});
