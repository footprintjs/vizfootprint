// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { MarkScreen } from '../contract/locate.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { createDashboardContext, DashboardContextProvider, useCustomChart } from './index.js';

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 20, 20));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const chart = { viewId: 'wait', field: 'duration', title: 'Wait', unit: 'ms' };
function Meter({ value, screen, duplicate, unavailable, omitted }: {
  value: number; screen?: MarkScreen; duplicate?: boolean; unavailable?: string; omitted?: number;
}) {
  const refs = useCustomChart({
    viewId: 'wait', kind: 'custom', title: 'Wait', channels: { x: { field: 'duration', unit: 'ms', domain: [0, 10] } },
    marks: duplicate ? 2 : 1, omitted, unavailable, details: { renderer: 'meter' },
  }, screen);
  const datum = { key: 'private', label: 'North', measure: value };
  return <div ref={refs?.root}>
    <span ref={refs?.mark(datum)} style={{ width: value * 10 }}>{value}</span>
    {duplicate && <span ref={refs?.mark(datum)}>{value}</span>}
  </div>;
}

it('invalidates a fixed-axis measurement independently of its summary and retires the reader', async () => {
  const context = createDashboardContext();
  let grant: string | null = 'viewer';
  const assistant = createVizDashboardAssistant(context, { charts: [chart], revision: () => grant });
  const screen = assistant.marks('wait');
  const draw = (value: number, duplicate = false) => <DashboardContextProvider context={context}>
    <Meter value={value} screen={screen} duplicate={duplicate} omitted={1} />
  </DashboardContextProvider>;
  const view = render(draw(4));
  const snapshot = context.read();
  const first = await assistant.prepareWithMeasurements();
  expect(first.measurements).toMatchObject({ ok: true, charts: [{ omitted: 1 }], marks: [{ measure: 4 }] });
  expect(JSON.stringify(first.measurements)).not.toContain('private');
  first.acknowledge();
  view.rerender(draw(4));
  expect(first.current()).toBe(true);
  view.rerender(draw(6));
  expect(context.read()).toBe(snapshot);
  expect(first.current()).toBe(false);
  expect(await first.call('chart_context')).toMatchObject({ reason: 'refresh_context' });
  const next = await assistant.prepareWithMeasurements(true);
  expect(next.packet).toMatchObject({ kind: 'delta', changed: [] });
  expect(JSON.stringify(next.measurements)).toContain('"measure":6');
  grant = null;
  expect(next.current()).toBe(false);
  grant = 'viewer';
  expect(next.current()).toBe(false);
  view.rerender(draw(6, true));
  expect((await assistant.prepareWithMeasurements()).measurements).toMatchObject({ reason: 'ambiguous' });
  view.unmount();
  expect(context.read().charts).toEqual([]);
  expect((await assistant.prepareWithMeasurements()).measurements).toMatchObject({ reason: 'unavailable' });
  assistant.dispose();
});

it('reports zero omitted marks by default and keeps a measured zero', async () => {
  const context = createDashboardContext();
  const assistant = createVizDashboardAssistant(context, { charts: [chart], revision: () => 'v' });
  const view = render(<DashboardContextProvider context={context}>
    <Meter value={0} screen={assistant.marks('wait')} />
  </DashboardContextProvider>);
  const turn = await assistant.prepareWithMeasurements();
  expect(turn.measurements).toMatchObject({ ok: true, charts: [{ omitted: 0 }], marks: [{ measure: 0 }] });
  view.unmount();
  assistant.dispose();
});

it('a summary never enrolls a reader and a restricted chart never attaches a supplied screen', async () => {
  const context = createDashboardContext({ includeValues: false });
  const screen = { attach: vi.fn(() => () => {}) };
  const view = render(<Meter value={9} screen={screen} />);
  view.rerender(<DashboardContextProvider context={context}><Meter value={9} screen={screen} /></DashboardContextProvider>);
  expect(context.read().charts[0]).toMatchObject({ kind: 'custom', channels: { x: { unit: 'ms', domain: undefined } }, details: undefined });
  const assistant = createVizDashboardAssistant(context, { charts: [], describeOnly: ['wait'], revision: () => 'v' });
  const turn = assistant.prepare();
  expect(turn.system).toContain('structure only');
  expect(await turn.call('chart_context')).toMatchObject({ ok: false });
  assistant.dispose();
  const open = createDashboardContext();
  view.rerender(<DashboardContextProvider context={open}><Meter value={9} /></DashboardContextProvider>);
  expect(open.read().charts[0]?.details).toEqual({ renderer: 'meter' });
  view.rerender(<DashboardContextProvider context={open}><Meter value={9} screen={screen} unavailable="Loading" /></DashboardContextProvider>);
  expect(screen.attach).not.toHaveBeenCalled();
});
