// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizBar } from '../charts/VizBar.js';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import {
  createVizDashboardAssistant, createVizScreenTools, LINGER_MS, type BarFrame, type BarScreen, type MarkFrame,
} from './index.js';

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  vi.useRealTimers();
});
const chart = { viewId: 'teams', title: 'Members', field: 'region', unit: 'people' };
const box = () => ({ left: 0, top: 0, width: 400, height: 250 }) as DOMRect;

it('reports only confirmed points and follows the actual lingering ring without consuming the next point', async () => {
  vi.useFakeTimers();
  const dashboard = createDashboardContext();
  const onShown = vi.fn(), emit = vi.fn();
  let scope: string | null = null;
  const app = createVizDashboardAssistant(dashboard, {
    charts: [chart], onePointPerMessage: true, onShown, revision: () => 'same', scope: () => scope,
  });
  expect(app.usable()).toEqual([]);
  scope = 'granted';
  expect(app.usable()).toEqual([{ viewId: 'teams', state: 'unmounted' }]);
  const data = [{ category: 'Blue', count: 4 }, { category: 'Orange', count: 8 }];
  const bar = (screen: BarScreen) => <DashboardContextProvider context={dashboard}>
    <VizBar viewId={chart.viewId} field={chart.field} data={data} screen={screen} onEmit={emit} />
  </DashboardContextProvider>;
  const original = app.bar('teams');
  const host = render(bar(original));
  const svg = host.container.querySelector('svg')!;
  expect(app.usable()[0]!.state).toBe('hidden');
  svg.getBoundingClientRect = box;
  document.elementFromPoint = () => svg;
  expect(app.usable()[0]!.state).toBe('drawn');
  const first = await app.prepareWithMeasurements();
  const read = first.measurements;
  if (!read.ok || read.kind !== 'full') throw Error('Expected measurements');
  expect(read.charts[0]).not.toHaveProperty('field');
  const point = (mark: string) => first.call('point_at_mark', { snapshot: read.snapshot, mark });
  expect(await point('unknown')).toMatchObject({ ok: false });
  expect(onShown).not.toHaveBeenCalled();
  expect(app.cueShowing()).toBe(false);
  for (const [i, row] of data.entries()) {
    expect(await point(read.marks[i]!.mark)).toMatchObject({ display: 'shown' });
    expect(app.cueShowing()).toBe(true);
    expect(app.usable()[0]!.state).toBe('drawn');
    expect(onShown).toHaveBeenNthCalledWith(i + 1, {
      viewId: 'teams', field: 'region', label: row.category, unit: 'people', measure: row.count,
    });
    vi.advanceTimersByTime(LINGER_MS);
    expect(app.cueShowing()).toBe(false);
  }
  expect(emit).not.toHaveBeenCalled();
  const replacement = app.rebind('teams');
  expect(app.usable()[0]!.state).toBe('unmounted');
  expect(first.current()).toBe(false);
  expect(() => original.attach(() => undefined)).toThrow('Retired');
  host.rerender(bar(replacement));
  const next = await app.prepareWithMeasurements();
  expect(next.current()).toBe(true);
  original.changed?.();
  expect(next.current()).toBe(true);
  expect(await point(read.marks[0]!.mark)).toMatchObject({ reason: 'refresh_context' });
  expect(onShown).toHaveBeenCalledTimes(2);
  onShown.mockImplementationOnce(() => { scope = null; });
  const fresh = next.measurements;
  if (!fresh.ok || fresh.kind !== 'full') throw Error('Expected new measurements');
  expect(await next.call('point_at_mark', { snapshot: fresh.snapshot, mark: fresh.marks[0]!.mark }))
    .toMatchObject({ reason: 'refresh_context' });
  expect(app.cueShowing()).toBe(false);
  app.dispose();
  expect(app.usable()).toEqual([]);
});

it('checks host authorization before inspecting the next chart, even between turns', () => {
  const dashboard = createDashboardContext();
  let scope = 'one';
  let revision = () => 'r';
  const app = createVizDashboardAssistant(dashboard, {
    charts: [chart, { ...chart, viewId: 'other' }], revision: () => revision(), scope: () => scope,
  });
  const second = vi.fn();
  app.marks('teams').attach(() => { scope = 'two'; return undefined; });
  app.marks('other').attach(second);
  expect(app.usable()).toEqual([]);
  expect(second).not.toHaveBeenCalled();
  revision = () => { throw Error('private'); };
  expect(app.usable()).toEqual([]);
  app.dispose();
  const ordinary = createVizDashboardAssistant(dashboard, { charts: [chart], revision: () => 'r' });
  expect(ordinary.usable()).toEqual([{ viewId: 'teams', state: 'unmounted' }]);
  ordinary.dispose();
});

it('distinguishes duplicate, missing, throwing, empty and drawn readers, including a reentrant revocation', () => {
  let grant: string | null = 'allowed';
  const port = createVizScreenTools({ charts: [chart], revision: () => grant });
  const status = () => port.usable()[0]?.state;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const item = document.createElementNS(svg.namespaceURI, 'rect');
  document.body.append(svg);
  svg.append(item);
  svg.getBoundingClientRect = item.getBoundingClientRect = box;
  const frame: MarkFrame = { element: svg, omitted: 0,
    marks: [{ label: 'Blue', measure: 3, outline: 'none', element: item, key: 'private' }] };
  const read = () => frame;
  const binding = port.marks('teams');
  const detach = binding.attach(read);
  const second = binding.attach(read);
  expect(status()).toBe('duplicate');
  second();
  expect(status()).toBe('drawn');
  const next = port.rebind('teams');
  const earlier = next.attach(() => undefined);
  detach();
  expect(status()).toBe('unavailable');
  earlier();
  const empty = port.marks('teams').attach(() => ({ ...frame, marks: [] }));
  expect(status()).toBe('empty');
  empty();
  const unsupported = port.marks('teams').attach(() => ({ ...frame, marks: 'unsupported' as const }));
  expect(status()).toBe('unavailable');
  unsupported();
  const fail = port.marks('teams').attach(() => { throw Error('private'); });
  expect(status()).toBe('unavailable');
  fail();
  const bar: BarFrame = { ...chart, element: svg, bars: [], omitted: 0, locate: () => { throw Error('unused'); } };
  for (const [patch, expected] of [
    [{}, 'empty'], [{ field: 'wrong' }, 'unavailable'], [{ viewId: 'wrong' }, 'unavailable'], [{ bars: 'ambiguous' }, 'unavailable'],
  ] as const) {
    const stop = port.bar('teams').attach(() => ({ ...bar, ...patch }));
    expect(status()).toBe(expected);
    stop();
  }
  port.marks('teams').attach(() => { grant = null; return frame; });
  expect(port.usable()).toEqual([]);
  port.dispose();
});

it('keeps the narrowing directory when 25 actual marks cannot all fit in the first read', async () => {
  const context = createDashboardContext();
  const app = createVizDashboardAssistant(context, { charts: [chart], pages: true, revision: () => 'r' });
  const data = Array.from({ length: 25 }, (_, i) => ({ category: 'group ' + i, count: i + 1 }));
  const host = render(<VizBar data={data} field={chart.field} viewId={chart.viewId} screen={app.bar(chart.viewId)} />);
  host.container.querySelector('svg')!.getBoundingClientRect = box;
  const turn = await app.prepareWithMeasurements();
  expect(turn.measurements).toEqual({
    ok: false, reason: 'context_too_large', retry: 'read_one_chart',
    charts: [{ chart: 'c1', title: 'Members', unit: 'people' }],
  });
  expect(await turn.call('chart_context', { chart: 'c1', limit: 1 })).toMatchObject({
    ok: true, charts: [{ total: 25, nextOffset: 1 }], marks: [{ label: 'group 0' }],
  });
  app.dispose();
});
