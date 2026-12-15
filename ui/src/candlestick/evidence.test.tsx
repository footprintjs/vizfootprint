// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider } from '../chartContext/index.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { applyMeasurementUpdate } from '../pointer/screenMeasurements.js';
import { VizCandlestick, type Candle } from './index.js';

const chart = { viewId: 'weekly', field: 'period', unit: 'USD', title: 'Weekly price' };
const options = { charts: [chart], revision: () => 'view', scope: () => 'conversation' };
const props = { ...chart, width: 320, height: 212 };
const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((period, i) =>
  ({ period, open: i, high: i + 4, low: i - 1, close: i + 3 }));

beforeEach(() => {
  // jsdom has no layout. Exercise the real mounted SVG reader and both context chains.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(2, 2, 8, 3));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('registers four endpoints per candle and retires old point IDs after a fixed-scale close edit', async () => {
  const context = createDashboardContext();
  const agent = createVizDashboardAssistant(context, options);
  const draw = (close: number) => <DashboardContextProvider context={context}>
    <VizCandlestick {...props} domain={[-5, 10]} screen={agent.marks(chart.viewId)}
      selected="Mon" onSelect={() => {}} data={week.map(row => row.period === 'Mon' ? { ...row, close } : row)}/>
  </DashboardContextProvider>;
  const app = render(draw(3));
  expect(context.read().charts[0]).toMatchObject({
    kind: 'custom', viewId: 'weekly', marks: 20, omitted: 0, actions: ['select'],
    channels: {
      x: { field: 'period', domain: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] },
      y: { domain: [-5, 10], unit: 'USD' },
    },
    details: { glyph: 'candlestick', periods: 5, selected: 'Mon' },
    selections: [{ kind: 'point', field: 'period', value: 'Mon' }],
  });
  const first = await agent.prepareWithMeasurements();
  const initial = applyMeasurementUpdate(undefined, first.measurements)!;
  expect(initial.marks).toHaveLength(20);
  expect(initial.marks.slice(0, 4)).toMatchObject([
    { label: 'Mon · open', measure: 0, outline: 'selected' },
    { label: 'Mon · high', measure: 4, outline: 'selected' },
    { label: 'Mon · low', measure: -1, outline: 'selected' },
    { label: 'Mon · close', measure: 3, outline: 'selected' },
  ]);
  expect(initial.marks[4]).toMatchObject({ label: 'Tue · open', measure: 1, outline: 'none' });
  first.acknowledge();
  app.rerender(draw(2));
  expect(first.current()).toBe(false);
  expect(await first.call('point_at_mark')).toMatchObject({ ok: false, reason: 'refresh_context' });
  const next = await agent.prepareWithMeasurements(true);
  expect(next.packet).toMatchObject({ kind: 'delta', changed: [] });
  expect(next.measurements).toMatchObject({ kind: 'delta', changes: [{ index: 3, label: 'Mon · close', measure: 2 }] });
  const current = applyMeasurementUpdate(initial, next.measurements)!;
  expect(current.marks[3]!.mark).not.toBe(initial.marks[3]!.mark);
  expect(current.marks[3]!.measure).toBe(2);
  app.unmount();
  expect(next.current()).toBe(false);
  expect(context.read().charts).toEqual([]);
  agent.dispose();
});

it('counts one omitted period, clears its selection and withdraws all marks on ambiguity', async () => {
  const context = createDashboardContext();
  const agent = createVizDashboardAssistant(context, options);
  const draw = (data: readonly Candle[]) => <DashboardContextProvider context={context}>
    <VizCandlestick {...props} data={data} selected="Thu" screen={agent.marks(chart.viewId)}/>
  </DashboardContextProvider>;
  const app = render(draw(week.map(row => row.period === 'Thu' ? { ...row, close: null } : row)));
  const description = context.read().charts[0]!;
  expect(description).toMatchObject({ marks: 16, omitted: 1, actions: [], selections: [] });
  expect(description.details?.selected).toBeUndefined();
  expect(description.channels.y?.domain).toEqual([-1.45, 8.45]);
  const packet = await agent.prepareWithMeasurements();
  const visible = applyMeasurementUpdate(undefined, packet.measurements)!;
  expect(visible.charts[0]!.omitted).toBe(1);
  expect(visible.marks).toHaveLength(16);
  expect(visible.marks.every(mark => !mark.label.startsWith('Thu') && mark.outline === 'none')).toBe(true);
  app.rerender(draw([...week, week[0]!]));
  expect(packet.current()).toBe(false);
  expect(context.read().charts[0]?.unavailable).toMatch(/Duplicate/);
  expect((await agent.prepareWithMeasurements()).measurements.ok).toBe(false);
  agent.dispose();
});

it('attaches only with permission, withholds the period and endpoints, and invalidates a withdrawn reader', () => {
  const visible = createDashboardContext();
  const privateView = createDashboardContext({ includeValues: false });
  const release = vi.fn();
  const attach = vi.fn(() => release);
  const draw = (context: typeof visible | null) => <DashboardContextProvider context={context}>
    <VizCandlestick {...props} data={week} selected="Wed" screen={{ attach }}/>
  </DashboardContextProvider>;
  const app = render(draw(null));
  expect(attach).not.toHaveBeenCalled();
  app.rerender(draw(visible));
  expect(attach).toHaveBeenCalledOnce();
  app.rerender(draw(privateView));
  expect(release).toHaveBeenCalledOnce();
  expect(attach).toHaveBeenCalledOnce();
  const chart = privateView.read().charts[0]!;
  expect(chart.details).toBeUndefined();
  expect(chart.channels.y?.domain).toBeUndefined();
  expect(JSON.stringify(chart)).not.toContain('Wed');
});
