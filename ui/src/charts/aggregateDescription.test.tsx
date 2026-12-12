// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { selectionForView } from '../contract/selection.js';
import { hoverPort } from './hover/index.js';
import { VizBar } from './VizBar.js';
import { VizBoxPlot } from './VizBoxPlot.js';
import { VizHeatmap } from './VizHeatmap.js';
import { VizFrame } from './VizFrame.js';

afterEach(cleanup);

function mount(chart: ReactNode) {
  const context = createDashboardContext();
  const wrap = (children: ReactNode) => <DashboardContextProvider context={context}>{children}</DashboardContextProvider>;
  const { container, rerender } = render(wrap(chart));
  return { container, read: () => context.read().charts[0]!, update: (next: ReactNode) => rerender(wrap(next)) };
}

describe('chart descriptions for host aggregates', () => {
  it('uses the current binding, painted scale and real zero, without disclosing row ids', () => {
    const data = [
      { category: 'A', count: 0, rowIds: ['private-row'] },
      { category: 'B', count: 8 },
      { category: 'C', count: NaN },
    ];
    const { read, update } = mount(
      <VizBar field="old" encoding={{ category: 'region' }} data={data} selected="A"
        domain={{ categories: ['B', 'A', 'gap'], y: [1, 20] }}
        hover={hoverPort(['private-row'], vi.fn())} onEmit={vi.fn()} onReencodeRequest={vi.fn()} />,
    );
    expect(read()).toMatchObject({
      kind: 'bar', title: 'count by region', marks: 2, omitted: 1, hovered: 1,
      channels: {
        x: { field: 'region', domain: ['B', 'A', 'gap', 'C'], scale: 'band' },
        y: { label: 'count', domain: [0, 20], scale: 'linear' },
      },
      actions: ['select', 'brush', 'hover', 'reencode'],
    });
    expect(JSON.stringify(read())).not.toContain('private-row');
    expect(read().outline).toEqual({ values: ['A'], exclude: false });
    update(<VizBar ariaLabel="Grouped totals" data={[{ ...data[0]!, group: 'Blue' }, { ...data[1]!, group: 'Green' }]}
      groupField="team" domain={{ groups: ['Green', 'Blue'] }} />);
    expect(read()).toMatchObject({
      title: 'Grouped totals', marks: 2, omitted: 0, hovered: 0, actions: [],
      channels: { group: { field: 'team', domain: ['Green', 'Blue'] }, y: { domain: [0, 8] } },
    });
    update(<VizBar data={[]} />);
    expect(read().channels.y?.domain).toBeUndefined();
    expect(read().channels.group).toBeUndefined();
    update(<VizBar data={Array.from({ length: 9 }, (_, group) => ({ category: 'A', count: 4, group }))} groupField="team" />);
    expect(read().unavailable).toContain('9 groups');
  });

  it('distinguishes omitted boxes from missing outliers, and reads the drawn numeric or date domain', () => {
    const box = { category: 'A', whiskerLo: 0, q1: 1, median: 2, q3: 3, whiskerHi: 4, outliers: [8, NaN], count: 9 };
    const { read, update } = mount(
      <VizBoxPlot data={[box, { ...box, category: 'B', q1: NaN }]} selected="A"
        encoding={{ x: 'class', y: 'elapsed' }} fieldLabels={[{ field: 'elapsed', label: 'Time', unit: 'ms' }]}
        onEmit={vi.fn()} onReencode={vi.fn()} domain={{ y: [0, 10] }} />,
    );
    expect(read()).toMatchObject({
      kind: 'boxplot', marks: 1, omitted: 1, actions: ['select', 'reencode'], details: { missingOutliers: 1 },
      channels: {
        x: { field: 'class', scale: 'band' },
        y: { field: 'elapsed', unit: 'ms', scale: 'linear', domain: [0, 10] },
      },
    });
    const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04', '2026-01-05'] as const;
    update(<VizBoxPlot data={[{ ...box, whiskerLo: dates[0], q1: dates[1], median: dates[2], q3: dates[3], whiskerHi: dates[4], outliers: [] }]} />);
    expect(read().channels.y?.scale).toBe('date');
    update(<VizBoxPlot data={[]} />);
    expect(read().channels.y?.domain).toBeUndefined();
    expect(read().actions).toEqual([]);
  });

  it('counts drawn heatmap tiles including sparse combinations, skipping unknowns and unplaceable cells', () => {
    const data = [
      { x0: 1, x1: 10, y: 'A', count: 6 },
      { x0: 10, x1: 100, y: 'B', count: 0 },
      { x0: 10, x1: 100, y: 'A', count: NaN },
      { x0: 0, x1: 1, y: 'A', count: 2 },
    ];
    const selection = selectionForView([{ viewId: 'heatmap', field: 'price × region', kind: 'cell', value: [[10, 100], 'B'], fields: ['price', 'region'] }], 'heatmap');
    const { read, update, container } = mount(
      <VizHeatmap data={data} domain={{ transform: { x: 'log' } }} countLabel="visits" selection={selection}
        encoding={{ x: 'price', y: 'region' }} onEmit={vi.fn()} onReencodeRequest={vi.fn()} />,
    );
    expect(read()).toMatchObject({
      kind: 'heatmap', marks: 3, omitted: 2, actions: ['select', 'reencode'],
      details: { rows: 2, columns: 2, sparseCells: 1 },
      channels: {
        x: { field: 'price', scale: 'log', domain: [1, 100] },
        y: { field: 'region', domain: ['A', 'B'] },
        color: { label: 'visits', domain: [0, 6] },
      },
    });
    expect(read().selections).toHaveLength(1);
    expect(container.querySelectorAll('rect.vzf-heatcell')).toHaveLength(read().marks!);
    update(<VizHeatmap data={[{ x0: '2026-01-01', x1: '2026-01-02', y: 'A', count: 0 }]} />);
    expect(read().channels.x?.scale).toBe('date');
    expect(read().channels.color?.domain).toBeUndefined();
    update(<VizHeatmap data={[]} />);
    expect(read().channels.x?.domain).toBeUndefined();
    expect(read().actions).toEqual([]);
    update(<VizHeatmap data={data} width={10} />);
    expect(read().unavailable).toContain('too narrow');
  });

  it('withholds a visible count when bounds cut through the layer', () => {
    const { read, update } = mount(<VizBar data={[{ category: 'A', count: 9 }]} domain={{ y: [0, 5] }} />);
    const check = () => {
      expect(read().marks).toBeUndefined();
      expect(read().details?.outsideAxis).toBe(true);
    };
    check();
    update(<VizBoxPlot data={[{ category: 'A', whiskerLo: 0, q1: 1, median: 2, q3: 3, whiskerHi: 4, outliers: [8], count: 9 }]} domain={{ y: [0, 5] }} />);
    check();
    update(<VizHeatmap data={[{ x0: 0, x1: 50, y: 'A', count: 2 }]} domain={{ x: [0, 25] }} />);
    check();
  });

  it('keeps clipping in the description after the parent frame takes over the warning', () => {
    const context = createDashboardContext();
    const { container } = render(
      <DashboardContextProvider context={context}>
        <VizFrame layers={[{
          layerId: 'visits', kind: 'bar',
          render: () => <VizBar data={[{ category: 'A', count: 9 }]} domain={{ y: [0, 5] }} />,
        }]} />
      </DashboardContextProvider>,
    );
    expect(container.querySelector('li')?.textContent).toContain('outside');
    expect(container.querySelector('.vzf-outside-note')).toBeNull();
    const bars = context.read().charts.find(chart => chart.kind === 'bar')!;
    expect(bars.marks).toBeUndefined();
    expect(bars.details?.outsideAxis).toBe(true);
  });
});
