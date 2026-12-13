// @vitest-environment jsdom
import { afterEach, it, expect } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { createVizDashboardAssistant } from '../pointer/index.js';
import { VizBar } from '../charts/VizBar.js';
import { applyDashboardUpdate, createDashboardContext, DashboardContextProvider, DashboardContextScope, useChartDescription } from './index.js';

afterEach(cleanup);

function Dense() {
  useChartDescription(() => ({ viewId: 'scatter', kind: 'scatter', channels: {}, marks: 315 }));
  return null;
}

it('keeps one authorized owner of position while cards in separate roots mount, update and close', () => {
  const context = createDashboardContext();
  const at = (cursor: number, dataVersion: number) =>
    <DashboardContextProvider context={context} cursor={cursor} dataVersion={dataVersion}>
      <VizBar viewId="regions" data={[]} />
    </DashboardContextProvider>;
  const owner = render(at(12, 8));
  const sibling = render(<DashboardContextScope context={context}><Dense /></DashboardContextScope>);
  expect(context.read()).toMatchObject({ cursor: 12, dataVersion: 8, charts: [{ viewId: 'regions' }, { viewId: 'scatter' }] });
  owner.rerender(at(13, 9));
  sibling.unmount();
  expect(context.read()).toMatchObject({ cursor: 13, dataVersion: 9, charts: [{ viewId: 'regions' }] });
  owner.unmount();
  expect(context.read().cursor).toBeUndefined();
});

it('withholds hover without invalidating a real measurement, yet retires the turn on a value change', async () => {
  const dashboard = createDashboardContext({ includeValues: false, includeHover: false, hoverKeys: true });
  const chart = { viewId: 'bins', field: 'area', title: 'Group sizes', unit: 'groups',
    shareField: true, xLabel: 'Rows in group', binned: true };
  const options = { charts: [chart], revision: () => 'live' };
  const assistant = createVizDashboardAssistant(dashboard, { ...options,
    describeOnly: ['scatter'], focus: () => ({ viewId: 'bins', label: '9', rowCount: 53 }) });
  const view = (active: boolean, count = 2) =>
    <DashboardContextProvider context={dashboard} dataVersion={3} cursor={7}>
      <Dense />
      <VizBar viewId="bins" field={chart.field} screen={assistant.bar('bins')}
        hover={active ? { hovered: new Set(['private']), partly: new Set(['private']) } : undefined}
        data={[{ category: '9', count, rowIds: ['private'] }]} />
    </DashboardContextProvider>;
  const host = render(view(false));
  host.container.querySelector('svg')!.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect;
  expect(() => createVizDashboardAssistant(dashboard, options).prepare()).toThrow('unavailable');
  expect(() => createVizDashboardAssistant(dashboard, { ...options, describeOnly: ['bins'] })).toThrow('description-only');
  const first = await assistant.prepareWithMeasurements();
  expect(first.packet.focus?.selection?.rowCount).toBe(53);
  expect(first.measurements).toMatchObject({
    charts: [{ chart: 'c1', field: 'area', xLabel: 'Rows in group', binned: true }],
    marks: [{ label: '9', measure: 2 }],
  });
  expect(first.system).toContain('Never treat its displayed label as a field value');
  expect(dashboard.read().charts[0]).toMatchObject({ viewId: 'scatter', marks: 315 });
  const before = dashboard.read();
  expect(applyDashboardUpdate(undefined, first.packet)).toEqual(before);
  host.rerender(view(true));
  expect(JSON.stringify(dashboard.read())).not.toMatch(/hovered|partlyHovered|private/);
  expect(dashboard.read()).toBe(before);
  expect(first.current()).toBe(true);
  host.rerender(view(true, 9));
  expect(first.current()).toBe(false);
  assistant.dispose();
});
