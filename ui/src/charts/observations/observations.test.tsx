// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { locatePort } from '../../contract/locate.js';
import { VizBar } from '../VizBar.js';
import { VizLine } from '../VizLine.js';
import { runGeometry } from '../line/geometry.js';

afterEach(cleanup);

it('connects raw measurements to the original typed selection, chart context and evidence', () => {
  const context = createDashboardContext(), locate = locatePort(), emit = vi.fn();
  const data = [{ d: 3, v: 4, key: 90 }, { d: 3, v: -6, key: 91 }, { d: 5, v: null }];
  const frame = (bar: React.ReactNode) => <DashboardContextProvider context={context}>{bar}</DashboardContextProvider>;
  const page = render(frame(<VizBar data={data} x="d" y="v" aggregate="sum" idField="key"
    onEmit={emit} locate={locate} />));
  expect(context.read().charts[0]).toMatchObject({
    marks: 1, omitted: 1, channels: { x: { field: 'd' }, y: { field: 'v' } }, details: { aggregate: 'sum' },
  });
  page.container.querySelector('svg')!.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 360, height: 340 }) as DOMRect;
  expect(locate.locate({ kind: 'mark', mark: { by: 'row', id: '91' } }).found).toBe(true);
  fireEvent.click(page.getByRole('button', { name: /select 3 \(-2\)/ }));
  expect(emit).toHaveBeenCalledWith(expect.objectContaining({ rawValue: 3 }));
  page.rerender(frame(<VizBar data={data} x="d" />));
  expect(context.read().charts[0]).toMatchObject({ marks: 2, omitted: 0, details: { aggregate: 'count' } });
  page.rerender(frame(<VizBar data={data} x="unused" encoding={{ category: 'd', y: 'v' }}
    measure={{ field: 'v', unit: 'ms' }} />));
  expect(context.read().charts[0]).toMatchObject({ marks: 1, details: { aggregate: 'mean' } });
  page.rerender(frame(<VizBar data={[{ category: 'Tea', count: 4 }]} />));
  expect(context.read().charts[0]!.details?.aggregate).toBeUndefined();
});

it('retains missing positions as gaps, handles real dates and updates the rendered statistic', () => {
  const context = createDashboardContext();
  const line = (element: React.ReactNode) => <DashboardContextProvider context={context}>{element}</DashboardContextProvider>;
  const data = [1, 2, null, 4, 5].map((v, index) => ({ day: new Date(Date.UTC(2026, 0, index + 1)), v }));
  const page = render(line(<VizLine data={data} x="day" y="v" />));
  expect(context.read().charts[0]).toMatchObject({
    marks: 4, omitted: 1, channels: { x: { field: 'day', scale: 'date' } }, details: { aggregate: 'mean' },
  });
  expect(page.container.querySelectorAll('.vzf-line-series path').length).toBe(2);
  const groups = [{ day: '2026-01-01', v: 1, k: 'blue' }, { day: '2026-01-01', v: 2, k: 'blue' },
    { day: '2026-01-02', v: 7, k: 'red' }, { day: '2026-01-03', v: 0, k: null }];
  page.rerender(line(<VizLine data={groups} x="day" y="v" seriesField="k" aggregate="sum" />));
  expect(context.read().charts[0]).toMatchObject({ marks: 2, details: { aggregate: 'sum' } });
  page.rerender(line(<VizLine data={[{ t: 1 }, { t: 1 }, { t: 2 }]} x="t" />));
  expect(context.read().charts[0]).toMatchObject({ marks: 2, details: { aggregate: 'count' } });
  page.rerender(line(<VizLine x="day" y="v" yLabel="value" data={[{ t: 'bad' }, ...groups]}
    encoding={{ x: 'day', y: 'v', color: 'k' }} />));
  expect(context.read().charts[0]!.omitted).toBeGreaterThan(0);
});

it('applies the requested reduction per series and position', () => {
  const input = [3, 5].map(value => ({ at: 1, value }));
  expect(runGeometry(input, 'sum').series[0]!.points[0]!.mean).toBe(8);
  expect(runGeometry(input, 'count').series[0]!.points[0]!.mean).toBe(2);
  expect(runGeometry(input).series[0]!.points[0]!.mean).toBe(4);
});

it('reports input omissions even if every bar was omitted', () => {
  const context = createDashboardContext();
  const page = render(<DashboardContextProvider context={context}>
    <VizBar data={[{ d: 'A', v: null }]} x="d" y="v" />
  </DashboardContextProvider>);
  expect(context.read().charts[0]).toMatchObject({ marks: 0, omitted: 1 });
  const svg = page.container.querySelector('svg')!;
  expect(svg.getAttribute('aria-label')).toContain('1 row draws nothing: 1 has no value to draw');
  expect(svg.textContent).not.toContain('no rows');
});

it('keeps the active measure separate from a previous encoding and removes source units from counts', () => {
  const context = createDashboardContext();
  const frame = (child: React.ReactNode) => <DashboardContextProvider context={context}>{child}</DashboardContextProvider>;
  const data = [{ t: 1, ms: 2, cost: 4 }];
  const measure = { field: 'ms', unit: 'ms' };
  const common = { x: 't', y: 'ms', data, fieldLabels: [measure] };
  const page = render(frame(<VizBar {...common} encoding={{ y: 'cost' }} measure={measure}/>));
  const axis = () => context.read().charts[0]!.channels.y!;
  expect(axis()).toMatchObject({ field: 'cost', label: 'mean cost' });
  expect(axis().unit).toBeUndefined();
  page.rerender(frame(<VizBar {...common} aggregate="count" measure={measure}/>));
  expect(axis().unit).toBeUndefined();
  expect(axis().label).toBe('count ms');
  page.rerender(frame(<VizLine {...common} aggregate="count" />));
  expect(axis().unit).toBeUndefined();
});

it.each(['desk', 'category'])('keeps prepared bar heights when x is undefined and category binds to %s', category => {
  const props = { data: [{ category: 'Tea', count: 4 }], encoding: { category } };
  const page = render(<VizBar {...props} />);
  expect(page.getByRole('button', { name: /Tea \(4\)/ })).toBeTruthy();
  const original = page.container.innerHTML;
  page.rerender(<VizBar {...{ ...props, x: undefined }} />);
  expect(page.container.innerHTML).toBe(original);
});
