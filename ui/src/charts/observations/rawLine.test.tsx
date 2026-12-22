// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import type { MarkFrame, MarkScreen } from '../../contract/locate.js';
import { VizLine } from '../VizLine.js';

afterEach(cleanup);

function reader() {
  let read!: () => MarkFrame | undefined;
  const screen: MarkScreen = { attach(get) { read = get; return () => {}; } };
  const context = createDashboardContext();
  const frame = (line: React.ReactNode) =>
    <DashboardContextProvider context={context}>{line}</DashboardContextProvider>;
  return { screen, frame, chart: () => context.read().charts[0]!, marks: () => read()! };
}

it('keeps the statistic and precision of line readings when the aggregation changes', () => {
  const { screen, frame, chart, marks } = reader();
  const data = [{ x: 1, y: 1 }, { x: 1, y: 2.125 }];
  const page = render(frame(<VizLine data={data} x="x" y="y" screen={screen} />));
  const title = () => page.container.querySelector('.vzf-line-dot title')!.textContent;
  expect(title()).toBe('1 · mean y 1.56 (2 rows)');
  expect(marks().marks[0]).toMatchObject({ measure: 1.5625, mean: true });
  page.rerender(frame(<VizLine data={data} x="x" y="y" aggregate="sum" screen={screen} />));
  expect(title()).toBe('1 · sum y 3.125 (2 rows)');
  expect(marks().marks[0]).toMatchObject({ measure: 3.125, label: '1 · sum y' });
  expect(marks().marks[0]).not.toHaveProperty('mean', true);
  page.rerender(frame(<VizLine data={data} x="x" y="y" yLabel="Time" aggregate="sum" screen={screen} />));
  expect(title()).toBe('1 · sum Time 3.125 (2 rows)');
  expect(chart().title).toBe('sum Time over x');
  page.rerender(frame(<VizLine data={data} x="x" screen={screen} />));
  expect(title()).toBe('1 · count 2 (2 rows)');
  expect(marks().marks[0]).not.toHaveProperty('mean', true);
  page.rerender(frame(<VizLine data={[...data, { x: 1, y: null }]} x="x" y="y" aggregate="count" />));
  expect(title()).toBe('1 · count y 2 (2 rows)');
  expect(chart().omitted).toBe(1);
});

it('keeps absent series out of the range and key while accounting for every source row', () => {
  const { screen, frame, chart, marks } = reader();
  const data = [{ t: 1, k: 0 }, { t: 2, k: false }, { t: 3, k: 'blue' }];
  const missing = [null, undefined, ' ', NaN].map(k => ({ t: 500, k }));
  const line = (rows: readonly object[]) => frame(<VizLine data={rows} x="t" seriesField="k" screen={screen} />);
  const page = render(line([...missing, ...data]));
  expect(chart()).toMatchObject({ omitted: 4, marks: 3, details: { series: 3, outsideScope: 0 },
    channels: { x: { domain: [1, 3] } } });
  expect(marks().omitted).toBe(4);
  expect(page.container.querySelector('.vzf-line-legend')!.textContent).not.toContain('all');
  expect(page.container.querySelector('svg')!.getAttribute('aria-label')).toContain('4 rows have no series');
  page.rerender(line(missing.slice(0, 1)));
  expect(chart()).toMatchObject({ omitted: 1, marks: 0, details: { series: 0 } });
  expect(page.container.querySelector('svg')!.getAttribute('aria-label')).toContain('1 row has no series');
  expect(page.container.textContent).toContain('1 row has no series');
});

it('distinguishes a missing x within a series from an absent series and a point outside the scope', () => {
  const { frame, chart, screen, marks } = reader();
  const data = [1, 2, null, 3, 4, 5].map(t => ({ t, k: 'blue' }));
  const page = render(frame(<VizLine data={[...data, { t: 2, k: null }]} x="t" seriesField="k"
    xDomain={[1, 4]} screen={screen} />));
  expect(chart()).toMatchObject({ marks: 4, omitted: 2, details: { series: 1, outsideScope: 1 } });
  expect(marks().omitted).toBe(3);
  expect(page.container.querySelectorAll('.vzf-line-path')).toHaveLength(2);
  expect(page.container.querySelector('.vzf-line-legend')).toBeNull();
});

it('a nonrepresentable sum breaks the run and reports its reason, even on a linear scale', () => {
  const { frame, chart } = reader();
  const huge = [Number.MAX_VALUE, Number.MAX_VALUE].map(y => ({ x: 2, y }));
  const data = [{ x: 1, y: 2 }, ...huge, { x: 3, y: 4 }];
  const line = (rows: readonly object[]) => frame(<VizLine data={rows} x="x" y="y" aggregate="sum" />);
  const page = render(line(data));
  expect(chart()).toMatchObject({ omitted: 2, marks: 2 });
  expect(page.container.querySelector('.vzf-line-path')).toBeNull();
  const words = () => page.container.querySelector('svg')!.getAttribute('aria-label');
  expect(words()).toContain('1 sum exceeds the numeric range');
  expect(words()).not.toMatch(/logarithmic|Infinity|NaN/);
  page.rerender(line([...huge, ...huge.map(({ y }) => ({ x: 4, y: -y }))]));
  expect(chart()).toMatchObject({ omitted: 4, marks: 0 });
  expect(words()).toContain('2 sums exceed the numeric range');
});

it('preserves prepared numeric points when a spread supplies an undefined x', () => {
  const data = [{ at: 1, value: 3 }];
  const props = { data, encoding: { x: 'time' } };
  const page = render(<VizLine {...props} />);
  const original = page.container.innerHTML;
  page.rerender(<VizLine {...{ ...props, x: undefined }} />);
  expect(page.container.innerHTML).toBe(original);
  page.rerender(<VizLine {...{ data, x: undefined }} />);
  expect(page.container.querySelector('.vzf-line-dot title')!.textContent).toBe('1 · mean value 3 (1 row)');
});

it.each([NaN, Infinity, -Infinity])('keeps calendar zoom and a gap across a nonfinite position %s', position => {
  const { frame, chart } = reader();
  const dates = ['2026-03-01', '2026-03-02', position, '2026-03-03', '2026-03-04'];
  const data = dates.map((day, i) => ({ day, v: i + 4 }));
  const page = render(frame(<VizLine x="day" y="v" data={data} onWindow={() => {}}
    window={{ x: ['2026-03-02', '2026-03-03'] }} />));
  expect(chart().channels.x?.scale).toBe('date');
  expect(page.container.querySelector('.vzf-window-reset')).toBeTruthy();
  page.rerender(frame(<VizLine x="day" y="v" data={data} />));
  expect(page.container.querySelectorAll('.vzf-line-series path')).toHaveLength(2);
  expect(chart().omitted).toBe(1);
});

it('uses the declared measure title on the axis and the mark unless the host overrides it', () => {
  const { frame, chart } = reader();
  const props = { data: [{ t: 1, reading: 12 }], x: 't', y: 'reading',
    fieldLabels: [{ field: 'reading', label: 'Latency', unit: 'ms' }] };
  const page = render(frame(<VizLine {...props} aggregate="sum" />));
  expect(chart().channels.y?.label).toBe('sum Latency (ms)');
  expect(page.container.querySelector('.vzf-line-dot title')!.textContent).toContain('sum Latency (ms) 12');
  page.rerender(frame(<VizLine {...props} aggregate="count" />));
  expect(chart().channels.y?.label).not.toContain('ms');
  expect(chart().channels.y?.unit).toBeUndefined();
});
