// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { selectionForView } from '../contract/selection.js';
import { categoricalMatrix } from './categoricalMatrix.js';
import { VizBar } from './VizBar.js';
import { VizLine } from './VizLine.js';
import { VizHistogram } from './VizHistogram.js';
import { VizScatter } from './VizScatter.js';

afterEach(cleanup);

const measurement = { statistic: 'Median', unit: 'min', scope: 'Departures', window: 'Monday morning' };

it('keeps raw line means but never averages already measured points, rounds a single reading or fills a gap', () => {
  const context = createDashboardContext();
  const repeated = [{ at: 4, value: 11 }, { at: 4, value: 21 }];
  const data = [{ at: 4, value: 13.2011 }, { at: 5, value: NaN }, { at: 6, value: 15 }];
  const chart = (points: typeof data, supplied?: typeof measurement) => <DashboardContextProvider context={context}>
    <VizLine data={points} dateField="time" valueField="wait" measurement={supplied} />
    <VizBar viewId="control" data={[{ category: 'desk', count: 1 }]} />
  </DashboardContextProvider>;
  const ui = render(chart(repeated));
  const title = () => ui.container.querySelector('.vzf-line-dot title')!.textContent!;
  const read = () => context.read().charts.find(chart => chart.kind === 'line')!;
  expect(title()).toContain('mean wait 16 (2 rows)');
  expect(read().details?.aggregate).toBe('mean');
  ui.rerender(chart(repeated, measurement));
  expect(ui.container.querySelector('.vzf-line-dot')).toBeNull();
  expect(read().unavailable).toMatch(/one measurement/i);
  expect(read().marks).toBeUndefined();
  ui.rerender(chart(data, measurement));
  expect(ui.container.querySelectorAll('.vzf-line-dot')).toHaveLength(2);
  expect(ui.container.querySelector('.vzf-line-path')).toBeNull();
  expect(title()).toContain('(min) 13.2011');
  expect(title()).toContain('Median');
  expect(read().channels.y!.unit).toBe('min');
  expect(read().omitted).toBe(1);
  const before = context.read();
  ui.rerender(chart(data, { ...measurement, statistic: 'Maximum' }));
  expect(title()).toContain('Maximum');
  expect(context.read().revision).toBeGreaterThan(before.revision);
  expect(context.forTurn(before)).toMatchObject({ kind: 'delta', changed: [{ chart: { details: { aggregate: 'Maximum' } } }] });
  expect(read().details).toMatchObject({ aggregate: 'Maximum', scope: 'Departures', window: 'Monday morning' });
});

it('keeps bar cells typed on direct and additive presses, including legacy string-only labels and mixed category slots', () => {
  const onEmit = vi.fn();
  const chart = (data: readonly { category: string; cell?: unknown; cells?: unknown[]; count: number }[], values: unknown[]) => {
    const selection = selectionForView([{ viewId: 'bar', kind: 'match', field: 'desk', value: { values } }], 'bar');
    return <VizBar field="desk" {...{ data, onEmit, selection }} />;
  };
  const ui = render(chart([{ category: '7', count: 2 }], [7]));
  const bar = () => ui.container.querySelector('.vzf-barrect')!;
  const selected = () => bar().classList.contains('vzf-selected');
  expect(selected()).toBe(false);
  fireEvent.click(bar());
  expect(onEmit).toHaveBeenLastCalledWith(expect.objectContaining({ rawValue: '7' }));
  ui.rerender(chart([{ category: '7', cell: 7, count: 2 }], ['7', 'other']));
  expect(selected()).toBe(false);
  fireEvent.click(bar(), { shiftKey: true });
  expect(onEmit).toHaveBeenLastCalledWith(expect.objectContaining({ rawValue: { values: ['other', 7] } }));
  ui.rerender(chart([{ category: '7', cells: [7, '7'], count: 2 }], [7]));
  expect(selected()).toBe(true);
});

it('keeps the measured context across native chart kinds while withholding it on values-off reads', () => {
  for (const includeValues of [true, false]) {
    const context = createDashboardContext({ includeValues });
    const ui = render(<DashboardContextProvider context={context}>
      <VizLine measurement={measurement} data={[{ at: 1, value: 24.781 }]} />
      <VizBar measurement={measurement} data={[{ category: 'A', count: 1 }]} />
      <VizScatter measurement={measurement} data={[{ id: 'one', x: 2, y: 4 }]} />
      <VizHistogram measurement={measurement} data={[{ x0: 0, x1: 10, count: 1 }]} />
    </DashboardContextProvider>);
    expect(context.read().charts).toHaveLength(4);
    expect(ui.queryByRole('button', { name: /Encode the/ })).toBeNull();
    for (const plot of ui.container.querySelectorAll('.vzf-chart')) expect(plot.getAttribute('aria-label')).toContain('Monday morning');
    for (const chart of context.read().charts) {
      const channel = chart.kind === 'histogram' ? 'x' : 'y';
      expect(chart.channels[channel]!.unit).toBe('min');
      if (includeValues) expect(chart.details).toMatchObject({ statistic: 'Median', scope: 'Departures', window: 'Monday morning' });
      else expect(JSON.stringify(chart)).not.toMatch(/Median|Departures|Monday morning|24\.781/);
    }
    ui.unmount();
  }
});

it('uses a symmetric domain for all-negative cells, distinguishes typed pairs and keeps zero distinct from missing', () => {
  const data = [{ desk: 7, early: true, change: -9 }, { desk: 8, early: false, change: -3 }];
  const matrix = categoricalMatrix(data, 'desk', 'early', 'change');
  expect(matrix.domain).toEqual([-9, 9]);
  expect(matrix.missingCells).toBe(2);
  expect(matrix.cell(8, true).value).toBeUndefined();
  expect(matrix.cell(8, false)).toMatchObject({ strength: 1 / 3, selected: false });
  expect(matrix.cell('7', true).value).toBeUndefined();
  const zero = data.map(row => ({ ...row, change: 0 }));
  for (const fields of [['desk', 'early'], ['other', 'early'], ['desk', 'other']] as const) {
    const selection = selectionForView([{ viewId: 'matrix', kind: 'cell', fields, field: 'desk × early', value: [7, true] }], 'matrix');
    const table = categoricalMatrix(zero, 'desk', 'early', 'change', selection);
    expect(table.domain).toEqual([0, 0]);
    expect(table.cell(7, true)).toMatchObject({
      value: 0, strength: 0, selected: fields[0] === 'desk' && fields[1] === 'early',
    });
    expect(table.cell(8, false).selected).toBe(false);
  }
});

it('leaves a long fixed measurement readable in the clipped title without a keyboard trap', () => {
  const unit = 'recorded minutes per 1,000 handled transactions in the interval';
  const ui = render(<VizLine measurement={{ ...measurement, unit }} valueField="wait" fieldLabels={[{ field: "wait", label: "Time" }]} data={[{ at: 1, value: 8 }]} />);
  expect(ui.container.querySelector('[data-vzf="axis-title"][data-field="wait"] title')!.textContent).toBe(`Time (${unit})`);
  expect(ui.queryByRole('button')).toBeNull();
});
