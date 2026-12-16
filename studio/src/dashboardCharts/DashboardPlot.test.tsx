// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { buildChart } from 'vizfootprint/dashboard-charts';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint-ui';
import { createVizScreenTools } from 'vizfootprint-ui/pointer';
import { DashboardChart } from './index.js';

afterEach(cleanup);

const measure = { field: 'delay', unit: 'ms', label: 'Wait' };
const recipe = {
  id: 'wait', title: 'Observed wait', goal: 'compare', aggregate: 'observed',
  measure, category: { field: 'desk' }, group: { field: 'shift' },
} as const;
const rows = [
  { desk: 'A', shift: 'Day', delay: 14, load: 5 }, { desk: 'A', shift: 'Night', delay: 7, load: 3 },
  { desk: 'B', shift: 'Day', delay: 8, load: 4 }, { desk: 'B', shift: 'Night', delay: 2, load: 1 },
];

it('fits a grouped comparison into the existing chart cell, preserving theme, measures, actions and filtered updates', async () => {
  const dashboard = createDashboardContext();
  const onEmit = vi.fn();
  const port = createVizScreenTools({
    charts: [{ viewId: 'embedded', title: recipe.title, unit: 'ms', field: 'desk' }], revision: () => 'viewer',
  });
  const cell = (input: typeof rows) => <DashboardContextProvider context={dashboard}>
    <DashboardChart layout="plot" recipe={recipe} data={buildChart(recipe, input)} viewId="embedded"
      width={510} height={220} colorOf={() => 'teal'} onEmit={onEmit} markScreen={port.marks('embedded')} />
  </DashboardContextProvider>;
  const view = render(cell(rows));
  const rects = () => [...view.container.querySelectorAll('.vzf-barrect')];
  expect(view.container.querySelector('figure,table')).toBeNull();
  expect(view.container.querySelector('svg.vzf-bar')!.getAttribute('viewBox')).toBe('0 0 510 220');
  expect(rects()).toHaveLength(4);
  expect(rects()[0]!.getAttribute('fill')).toBe('teal');
  expect(dashboard.read().charts).toMatchObject([{ viewId: 'embedded', marks: 4, channels: {
    x: { field: 'desk' }, y: measure, group: { field: 'shift' },
  } }]);
  for (const node of view.container.querySelectorAll('svg, .vzf-barrect')) {
    node.getBoundingClientRect = () => ({ width: 50, height: 100 }) as DOMRect;
  }
  const context = await port.call('chart_context');
  expect(context.ok).toBe(true);
  expect((context.marks as { measure: number }[]).map(m => m.measure).sort((a,b) => a-b)).toEqual([2,7,8,14]);
  fireEvent.click(rects()[0]!);
  expect(onEmit).toHaveBeenCalledWith(expect.objectContaining({ rawValue: 'A' }));
  view.rerender(cell(rows.slice(0, 2)));
  expect(rects()).toHaveLength(2);
  expect(dashboard.read().charts[0]!.marks).toBe(2);
  view.unmount();
  expect(dashboard.read().charts).toEqual([]);
  expect(await port.call('chart_context')).toMatchObject({ ok: false });
  port.dispose();
});

it('uses the native histogram and reports source omissions, preserves signed pairs and refuses a mismatched reading', () => {
  const histogram = { goal: 'distribution', measure, bins: 2, id: 'hist', title: 'Wait distribution' } as const;
  const matrix = { goal: 'correlation', fields: [measure, { field: 'load' }], id: 'matrix', title: 'Link' } as const;
  const dashboard = createDashboardContext();
  const data = buildChart(histogram, [...rows, { delay: null }]);
  const view = render(<DashboardChart layout="plot" recipe={histogram} data={data} />);
  expect(view.container.querySelectorAll('.vzf-hist-hit')).toHaveLength(2);
  expect(view.getByRole('note').textContent).toBe('1 of 5 rows omitted');
  const many = [...rows, ...Array.from({ length: 1200 }, () => ({ delay: null }))];
  view.rerender(<DashboardChart layout="plot" recipe={histogram} data={buildChart(histogram, many)} />);
  expect(view.getByRole('note').textContent).toBe('1,200 of 1,204 rows omitted');
  view.rerender(<DashboardChart layout="plot" recipe={histogram} data={data} width={540} height={220} />);
  expect(view.container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 540 200');
  view.rerender(<DashboardContextProvider context={dashboard}>
    <DashboardChart layout="plot" recipe={matrix} data={buildChart(matrix, rows)} />
  </DashboardContextProvider>);
  expect(view.getByRole('table', { name: 'Pearson correlation' })).toBeTruthy();
  expect(view.getByRole('region', { name: 'Link' }).parentElement!.style.gridTemplateRows).toBe('auto minmax(0, 1fr)');
  expect(dashboard.read().charts).toMatchObject([{ viewId: 'matrix', channels: { color: { scale: 'diverging' } } }]);
  view.rerender(<DashboardChart layout="plot" recipe={recipe} data={data} />);
  expect(view.getByRole('status').textContent).toMatch(/do not match/);
});

it('round-trips the actual category and ignores another field at the same address', () => {
  const desk = ' North  East ';
  const data = buildChart(recipe, [{ desk, shift: 'Day', delay: 4 }]);
  const onEmit = vi.fn();
  function plot(field: string, narrowed?: { column: string; reason: string }) {
    const predicate = () => true;
    const clauses = new Map([
      ['wait', { field, predicate, narrowed, kind: 'point' as const, value: desk }],
      ['other', { field, predicate, narrowed, kind: 'point' as const, value: desk, response: 'mirror' as const }],
      ['filter', { predicate, field: 'other', kind: 'point' as const, value: 'x' }],
    ]);
    return <DashboardChart layout="plot" recipe={recipe} data={data} onEmit={onEmit}
      selection={{ selfClauseId: 'wait', resolve: 'intersect', clauses }} />;
  }
  const view = render(plot('wrong'));
  const mark = () => view.container.querySelector('.vzf-barrect')!;
  expect(mark().classList.contains('vzf-selected')).toBe(false);
  fireEvent.click(mark());
  expect(onEmit).toHaveBeenLastCalledWith(expect.objectContaining({ rawValue: desk }));
  view.rerender(plot('desk', { column: 'desk', reason: 'No desk on this table.' }));
  expect(mark().classList.contains('vzf-selected')).toBe(false);
  view.rerender(plot('desk'));
  expect(mark().classList.contains('vzf-selected')).toBe(true);
  fireEvent.click(mark());
  expect(onEmit).toHaveBeenLastCalledWith(expect.objectContaining({ rawValue: null }));
});
