// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createDashboardContext, DashboardContextProvider, applyDashboardUpdate } from '../chartContext/index.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { Headline, IconArray } from './index.js';

const chart = { viewId: 'delivery', title: 'Delivered', field: 'arrived', unit: 'orders' };
const props = { id: chart.viewId, label: chart.title, field: chart.field, unit: chart.unit, recordKey: 'private-order' };
const context = () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 45, 50));
  const ctx = createDashboardContext();
  const agent = createVizDashboardAssistant(ctx, { charts: [chart], revision: () => 'screen' });
  return { ctx, agent };
};
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

it('measures only the observed value, updates context and withdraws the last reading on refusal', async () => {
  const { ctx, agent } = context();
  const grant = vi.fn(agent.marks);
  const onSelect = vi.fn();
  const draw = (value: number, total: number) => <DashboardContextProvider context={ctx}>
    <IconArray {...props} value={value} total={total} screen={grant} onSelect={onSelect} selectedKey={props.recordKey}/>
  </DashboardContextProvider>;
  const app = render(draw(13, 20));
  document.elementFromPoint = () => app.container.querySelector('svg path');
  const first = await agent.prepareWithMeasurements();
  expect(grant).toHaveBeenCalledExactlyOnceWith(chart.viewId);
  expect(first.measurements).toMatchObject({ ok: true, marks: [{ measure: 13, outline: 'selected' }] });
  expect(first.packet).toMatchObject({ charts: [{
    channels: { value: { field: 'arrived', unit: 'orders' } }, marks: 1, omitted: 0, actions: ['select'],
    details: { glyph: 'array', total: 20, icons: 10, icon: 'tile', selected: true },
  }] });
  expect(JSON.stringify([first.packet, first.measurements])).not.toContain(props.recordKey);
  const initial = applyDashboardUpdate(undefined, first.packet);
  if (!initial) throw new Error('Expected a full chart description');
  expect(initial.charts[0]?.details).not.toHaveProperty('value');
  const reading = first.measurements;
  if (!reading.ok || reading.kind !== 'full') throw new Error('Expected the first measured picture');
  const ask = { snapshot: reading.snapshot, mark: reading.marks[0]!.mark };
  expect(await first.call('point_at_mark', ask)).toMatchObject({ ok: true, display: 'shown', action: 'point_only' });
  expect(onSelect).not.toHaveBeenCalled();
  first.acknowledge();
  app.rerender(draw(0, 20));
  expect(first.current()).toBe(false);
  expect(await first.call('point_at_mark', ask)).toMatchObject({ reason: 'refresh_context' });
  const second = await agent.prepareWithMeasurements(true);
  expect(second.packet).toMatchObject({ kind: 'delta', changed: [] });
  expect(applyDashboardUpdate(initial, second.packet)).toEqual(ctx.read());
  expect(second.measurements).toMatchObject({ ok: true, marks: [{ measure: 0 }] });
  app.rerender(draw(13, 10));
  expect(second.current()).toBe(false);
  expect(ctx.read().charts[0]).toMatchObject({ omitted: 1, actions: [], unavailable: 'The value is outside the total.' });
  expect((await agent.prepareWithMeasurements()).measurements).toMatchObject({ ok: false });
  app.unmount();
  expect(ctx.read().charts).toEqual([]);
  agent.dispose();
});

it('accepts a direct screen binding while respecting the provider’s value policy', async () => {
  const { ctx, agent } = context();
  const hidden = createDashboardContext({ includeValues: false });
  const grant = vi.fn(agent.marks);
  const app = render(<DashboardContextProvider context={hidden}>
    <Headline {...props} value={13} callout="Withheld note" screen={grant}/>
  </DashboardContextProvider>);
  expect(hidden.read().charts[0]?.details).toBeUndefined();
  expect(grant).not.toHaveBeenCalled();
  app.rerender(<DashboardContextProvider context={ctx}>
    <Headline {...props} value={13} callout="Authorized note" screen={agent.marks(chart.viewId)}
      comparison={{ label: 'target', value: 10, unit: 'orders' }} />
  </DashboardContextProvider>);
  const read = await agent.prepareWithMeasurements();
  expect(read.measurements).toMatchObject({ ok: true, marks: [{ measure: 13, outline: 'none' }] });
  expect(ctx.read().charts[0]?.details).toEqual({ glyph: 'headline', selected: false });
  expect(JSON.stringify(read.packet)).not.toMatch(/Above|Authorized note|target|13 orders/);
  app.unmount();
  expect(read.current()).toBe(false);
  agent.dispose();
});
