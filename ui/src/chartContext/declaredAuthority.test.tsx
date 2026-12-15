// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { createDashboardContext, DashboardContextProvider, useCustomChart, useExpectedCharts } from './index.js';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('expires the turn when an unrelated declared layer disappears and restores from a full read', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 20, 20));
  const ctx = createDashboardContext();
  const options = {
    charts: [{ viewId: 'latency', title: 'Latency', field: 'duration', unit: 'ms' }],
    describeOnly: ['districts'], revision: () => 'same-data',
  };
  const strict = createVizDashboardAssistant(ctx, options);
  const app = createVizDashboardAssistant(ctx, { ...options, allowPartial: true });
  const screen = app.marks('latency');
  function Mounted() {
    useExpectedCharts(['latency', 'districts']);
    const refs = useCustomChart({ viewId: 'latency', kind: 'custom', channels: {}, marks: 1 }, screen);
    return <svg ref={refs?.root}>
      <circle ref={refs?.mark({ key: 'local', label: 'North', measure: 4 })} cx={10} cy={10} r={8} />
    </svg>;
  }
  function Districts() {
    useCustomChart({ viewId: 'districts', kind: 'custom', channels: {}, marks: 1 });
    return null;
  }
  const draw = (show: boolean) => <DashboardContextProvider context={ctx}>
    <Mounted />{show && <Districts />}
  </DashboardContextProvider>;
  const board = render(draw(true));
  const prior = await app.prepareWithMeasurements();
  expect(prior.measurements).toMatchObject({ ok: true, marks: [{ label: 'North', measure: 4 }] });
  prior.acknowledge();
  board.rerender(draw(false));
  expect(prior.current()).toBe(false);
  expect(await prior.call('point_at_mark')).toMatchObject({ ok: false, reason: 'refresh_context' });
  expect(() => strict.prepare()).toThrow('View unavailable');
  const incomplete = await app.prepareWithMeasurements(true);
  expect(incomplete.packet).toMatchObject({ kind: 'full', omittedCharts: 1, charts: [{ viewId: 'latency' }] });
  expect(incomplete.measurements).toEqual({ ok: false, reason: 'incomplete' });
  expect(incomplete.tools).toEqual([]);
  expect(await incomplete.call('chart_context')).toMatchObject({ ok: false, reason: 'incomplete' });
  incomplete.acknowledge();
  board.rerender(draw(true));
  expect(incomplete.current()).toBe(false);
  const restored = await app.prepareWithMeasurements(true);
  expect(restored.packet).toMatchObject({ kind: 'full', omittedCharts: 0 });
  expect(restored.measurements).toMatchObject({ ok: true, kind: 'full', marks: [{ measure: 4 }] });
  expect(prior.current()).toBe(false);
  strict.dispose();
  app.dispose();
});
