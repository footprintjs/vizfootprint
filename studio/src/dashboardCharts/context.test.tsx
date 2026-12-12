// @vitest-environment jsdom
import { render, cleanup } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { buildChart, type ChartRecipe } from 'vizfootprint/dashboard-charts';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint-ui';
import { DashboardChart } from './index.js';

afterEach(cleanup);

const measure = { field: 'delay', unit: 'ms' };
const rows = [
  { queue: 'A', delay: 2, region: 'North', capacity: 10 },
  { queue: 'A', delay: 4, region: 'North', capacity: 20 },
  { queue: 'B', delay: 6, region: 'South', capacity: 30 },
];

it('describes each approved chart, retires mismatched data, and shares no underlying rows', () => {
  const context = createDashboardContext();
  const draw = (recipe: ChartRecipe, data = buildChart(recipe, rows)) => (
    <DashboardContextProvider context={context}>
      <DashboardChart recipe={recipe} data={data} />
    </DashboardContextProvider>
  );
  const bar = { id: 'one', title: 'Queue means', goal: 'compare', aggregate: 'mean', measure, category: { field: 'queue' } } as const;
  const hist = { id: 'two', title: 'Counts', goal: 'distribution', measure, group: { field: 'region' }, bins: 2 } as const;
  const matrix = { id: 'three', title: 'Relationships', goal: 'correlation', fields: [measure, { field: 'capacity' }] } as const;
  const view = render(draw(bar));
  const first = context.read();
  expect(first.charts).toMatchObject([{ kind: 'bar', marks: 2, channels: { x: measure, y: bar.category }, actions: [] }]);
  view.rerender(draw(hist));
  expect(context.read().charts).toMatchObject([{ kind: 'histogram', marks: 4, channels: { x: measure, color: hist.group } }]);
  expect(JSON.stringify(context.read())).not.toContain('North');
  view.rerender(draw(matrix));
  expect(context.read().charts).toMatchObject([{ kind: 'heatmap', marks: 4, details: { missingCells: 0 },
    channels: { measure1: measure, measure2: { field: 'capacity' } } }]);
  const constant = rows.map(row => ({ ...row, capacity: 1 }));
  view.rerender(draw(matrix, buildChart(matrix, constant)));
  expect(context.read().charts[0]?.details?.missingCells).toBeGreaterThan(0);
  view.rerender(draw(bar, buildChart(hist, rows)));
  expect(context.read().charts).toEqual([]);
  view.rerender(draw(hist));
  view.unmount();
  expect(context.read().charts).toEqual([]);
  expect(first.charts[0]?.viewId).toBe('one');
});
