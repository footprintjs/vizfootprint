// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { bindChartContext, createDashboardContext } from '../binding/index.js';
import { d3Adapter, type D3Selection } from '../binding/d3.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { createChartAccess } from './source.js';

it('gives the reader and assistant the same completed D3 draw without consuming each other’s updates', async () => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const bar = document.createElementNS(svg.namespaceURI, 'rect');
  svg.append(bar);
  document.body.append(svg);
  svg.getBoundingClientRect = bar.getBoundingClientRect = () => new DOMRect(0, 0, 10, 10);
  const context = createDashboardContext();
  const chart = { viewId: 'v', field: 'city', title: 'Orders', unit: 'orders' };
  const assistant = createVizDashboardAssistant(context, { charts: [chart], revision: () => 'week' });
  const access = createChartAccess(context, { ...chart, screen: assistant.marks('v') });
  const adapter = d3Adapter<number>({
    title: chart.title, kind: 'bar', channels: { x: { field: 'city' }, y: { unit: chart.unit } },
    mark: measure => ({ key: 'private-1', label: 'North', measure }),
  });
  const sink = bindChartContext(context, { viewId: 'v', adapter, marks: () => access.screen });
  const join = (value: number): D3Selection<number> => ({ each(visit) { visit.call(bar, value); } });
  try {
    adapter.begin()(svg, join(4));
    const first = await assistant.prepareWithMeasurements();
    expect(first.measurements).toMatchObject({ ok: true, marks: access.read()!.rows });
    first.acknowledge();
    const finish = adapter.begin();
    expect(first.current()).toBe(false);
    expect(access.read()).toBeUndefined();
    finish(svg, join(6));
    expect(access.read()!.rows).toEqual([{ label: 'North', measure: 6, outline: 'none' }]);
    const next = await assistant.prepareWithMeasurements(true);
    expect(next.packet).toMatchObject({ kind: 'delta', changed: [] });
    expect(next.measurements).toMatchObject({ ok: true, marks: access.read()!.rows });
    expect(JSON.stringify([next.measurements, access.read()])).not.toContain('private-1');
    bar.remove();
    expect(access.read()?.rows).toBeUndefined();
    expect((await assistant.prepareWithMeasurements()).measurements).toMatchObject({ ok: false });
  } finally {
    sink.dispose();
    assistant.dispose();
    svg.remove();
  }
});

it('keeps the omitted count for both readers when no mark can be drawn', async () => {
  const element = document.createElement('div');
  document.body.append(element);
  element.getBoundingClientRect = () => new DOMRect(0, 0, 80, 40);
  const context = createDashboardContext();
  const chart = { viewId: 'orders', field: 'city', title: 'Orders', unit: 'orders' };
  const assistant = createVizDashboardAssistant(context, { charts: [chart], revision: () => 'week' });
  const access = createChartAccess(context, { ...chart, screen: assistant.marks(chart.viewId) });
  const sink = bindChartContext(context, { viewId: chart.viewId, marks: () => access.screen });
  try {
    sink.commit({ kind: 'custom', marks: 0, title: chart.title, channels: {} },
      () => ({ element, marks: [], omitted: 3 }));
    const turn = await assistant.prepareWithMeasurements();
    expect(turn.measurements).toMatchObject({ ok: true, marks: [], charts: [{ omitted: 3 }] });
    expect(access.read()?.summary).toContain('3 omitted from measurements');
    expect(access.read()?.rows).toBeUndefined();
    element.remove();
    expect(access.read()?.summary).not.toContain('3 omitted');
  } finally {
    sink.dispose();
    assistant.dispose();
    element.remove();
  }
});
