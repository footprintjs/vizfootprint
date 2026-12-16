// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { ChartAccess, createChartAccess } from '../accessibility/index.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { ReferenceLine, type ReferenceLineProps } from './index.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const plot = { viewId: 'signal-guide', label: 'Midpoint', unit: 'mV', width: 320, height: 180, domain: [-10, 10], axis: 'y' } as const;
const selector = '[data-vzf-reference-anchor]';
const picture = (props: ReferenceLineProps) => <svg><g transform="translate(30 12)"><ReferenceLine {...props} /></g></svg>;

it('uses the plot’s local coordinates and reserves the visible diamond for pointing', () => {
  const app = render(picture({ ...plot, value: 0 }));
  const group = app.getByRole('img', { name: 'Midpoint · 0 mV' });
  const line = group.querySelector('line')!;
  expect(['x1', 'y1', 'x2', 'y2'].map(name => line.getAttribute(name))).toEqual(['0', '90', '320', '90']);
  expect(group.getAttribute('pointer-events')).toBe('none');
  expect(group.querySelector('text')?.textContent).toBe('Midpoint · 0 mV');
  expect(group.querySelector(selector)?.getAttribute('transform')).toBe('translate(313 90)');
  expect(group.querySelectorAll('[pointer-events="all"]')).toHaveLength(1);
  expect(group.querySelector('[pointer-events="all"]')?.matches(selector)).toBe(true);
  app.rerender(picture({ ...plot, value: 10 }));
  expect(group.querySelector('text')?.getAttribute('y')).toBe('12');
  app.rerender(picture({ ...plot, value: 10, scale: 'log', axis: 'x', domain: [1, 100] }));
  expect(['x1', 'y1', 'x2', 'y2'].map(name => line.getAttribute(name))).toEqual(['160', '0', '160', '180']);
  expect(group.querySelector(selector)?.getAttribute('transform')).toBe('translate(160 7)');
  expect(group.querySelector('text')?.getAttribute('text-anchor')).toBe('start');
  app.rerender(picture({ ...plot, value: 9, axis: 'x' }));
  expect(group.querySelector('text')?.getAttribute('text-anchor')).toBe('end');
});

it('places the label in a host-reserved slot without moving the guide or repeating an ordinal', () => {
  const caption = { x: 45, y: -13, width: 160 };
  const app = render(picture({ ...plot, value: 5, axis: 'x', label: 'Period 5', unit: 'period', caption }));
  const group = app.getByRole('img', { name: 'Period 5' });
  const label = group.querySelector('text')!;
  expect(label.textContent).toBe('Period 5');
  expect(label.getAttribute('x')).toBe('205');
  expect(label.getAttribute('y')).toBe('-13');
  expect(group.querySelector(selector)?.getAttribute('transform')).toBe('translate(240 7)');
  app.rerender(picture({ ...plot, value: 6, caption: { ...caption, width: 48 } }));
  expect(label.getAttribute('textLength')).toBe('48');
  expect(label.textContent).toContain('6 mV');
  expect(group.getAttribute('aria-label')).toBe('Midpoint · 6 mV');
  app.rerender(picture({ ...plot, value: 6, caption: { ...caption, width: 0 } }));
  expect(app.container.querySelector(selector)).toBeNull();
  app.rerender(picture({ ...plot, value: 6, caption: { ...caption, y: NaN } }));
  expect(app.container.querySelector(selector)).toBeNull();
});

it('reports one measured guide using the exact label while separately accounting for missing operands', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 10, 10));
  const context = createDashboardContext();
  const chart = { viewId: plot.viewId, title: 'Reference', field: 'reference', unit: plot.unit };
  const assistant = createVizDashboardAssistant(context, { charts: [chart], revision: () => 'session' });
  const screen = assistant.marks(plot.viewId);
  const draw = (values: (number | null)[]) => <DashboardContextProvider context={context}>
    {picture({ ...plot, statistic: 'mean', values, screen })}
  </DashboardContextProvider>;
  const app = render(draw([-5, null, 5]));
  expect(app.getByRole('img', { name: 'Midpoint · 0 mV · 1 missing' })).toBeTruthy();
  expect(context.read().charts[0]).toMatchObject({
    kind: 'custom', marks: 1, omitted: 0, actions: [],
    channels: { y: { field: 'reference', domain: [-10, 10], scale: 'linear', unit: 'mV' } },
    details: { guide: 'mean', count: 2, missing: 1 },
  });
  const description = context.read();
  expect(description.charts[0]?.details).not.toHaveProperty('value');
  const first = await assistant.prepareWithMeasurements();
  expect(first.measurements).toMatchObject({ ok: true, marks: [{ label: plot.label, measure: 0 }] });
  first.acknowledge();
  app.rerender(draw([-3, null, 5]));
  expect(context.read()).toBe(description);
  expect(first.current()).toBe(false);
  expect(await first.call('point_at_mark')).toMatchObject({ reason: 'refresh_context' });
  const next = await assistant.prepareWithMeasurements(true);
  expect(next.packet).toMatchObject({ kind: 'delta', changed: [] });
  expect(JSON.stringify(next.measurements)).toContain('"measure":1');
  app.rerender(draw([]));
  expect(next.current()).toBe(false);
  expect(app.container.querySelector(selector)).toBeNull();
  app.unmount();
  expect(context.read().charts).toHaveLength(0);
  assistant.dispose();
});

it('is read out as its caption is written: a guide at a year keeps the year’s plain digits', () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 10, 10));
  const context = createDashboardContext();
  const access = createChartAccess(context, { viewId: plot.viewId, unit: 'year' });
  const app = render(<DashboardContextProvider context={context}>
    {picture({ ...plot, axis: 'x', unit: 'year', domain: [2000, 2020], value: 2008, screen: access.screen })}
    <ChartAccess access={access} />
  </DashboardContextProvider>);
  expect(app.getByRole('img', { name: 'Midpoint · 2008 year' })).toBeTruthy();
  expect(app.container.querySelector('td')?.textContent).toBe('2008');
});

it('withholds domains, custom details and all screen refs when the host restricts values', () => {
  const hidden = createDashboardContext({ includeValues: false });
  const context = createDashboardContext();
  const detach = vi.fn();
  const screen = { attach: vi.fn(() => detach) };
  const draw = (ctx: typeof hidden | null, value: number) => <DashboardContextProvider context={ctx}>
    {picture({ ...plot, value, screen })}
  </DashboardContextProvider>;
  const app = render(draw(null, 9));
  app.rerender(draw(hidden, 9));
  expect(app.container.querySelector('text')?.textContent).toBe('Midpoint · 9 mV');
  expect(hidden.read().charts[0]).toMatchObject({ channels: { y: { domain: undefined } }, details: undefined });
  app.rerender(draw(context, 11));
  expect(screen.attach).not.toHaveBeenCalled();
  expect(context.read().charts[0]).toMatchObject({ unavailable: 'Reference is outside the displayed range.', omitted: 1 });
  expect(app.container.querySelector('line')).toBeNull();
  app.rerender(draw(context, 8));
  expect(screen.attach).toHaveBeenCalledOnce();
  app.rerender(draw(hidden, 8));
  expect(detach).toHaveBeenCalledOnce();
});

it.each([
  ['a year', { label: 'Opened', unit: '', value: 2008, domain: [1990, 2020] }, 'Opened · 2008'],
  ['a sign', { label: 'Goal', unit: '%', value: 80, domain: [0, 100] }, 'Goal · 80%'],
  ['a word', { label: 'Goal', unit: 'flights', value: 3775, domain: [0, 5000] }, 'Goal · 3775 flights'],
] as const)('is written as its axis writes a value: %s', (_, line, said) => {
  const { container } = render(picture({ ...plot, axis: 'x', ...line }));
  expect(container.querySelector('text')!.textContent).toBe(said);
});
