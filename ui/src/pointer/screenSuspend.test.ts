// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { createVizDashboardAssistant, type BarFrame } from './index.js';

const first = { viewId: 'left', field: 'group', title: 'One', unit: 'people' };
const second = { ...first, viewId: 'right', title: 'Two', shareField: true };
const charts = [first, second];
function fixture(count = 1) {
  const data = { revision: 1, omittedCharts: 0, charts };
  const app = createVizDashboardAssistant({ read: () => data, forTurn: () => data }, {
    charts, pages: true, revision: () => 'r', linkFocus: true,
    focus: () => ({ viewId: first.viewId, label: '0', rowCount: 1 }),
  });
  function mount(chart: typeof first) {
    const element = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
    element.getBoundingClientRect = () => ({ width: 200, height: 150 }) as DOMRect;
    const bars = Array.from({ length: count }, (_, i) => ({ label: String(i), measure: i, outline: 'none' as const }));
    const reader = vi.fn((): BarFrame => ({
      ...chart, element, omitted: 0, bars, locate: () => ({ found: false, reason: 'no-mark', words: 'missing' }),
    }));
    const binding = app.bar(chart.viewId);
    return { reader, binding, detach: binding.attach(reader) };
  }
  return { app, left: mount(first), right: mount(second) };
}
afterEach(() => { document.body.replaceChildren(); });

it('withdraws one reader from inspection, measurements, paging and the directory while keeping stable chart ordinals', async () => {
  const { app, left } = fixture(25);
  const update = vi.fn();
  app.subscribe(update);
  left.reader.mockClear();
  app.suspend('left');
  app.suspend('left');
  await Promise.resolve();
  expect(update).toHaveBeenCalledOnce();
  expect(app.usable()[0]!.state).toBe('suspended');
  const turn = await app.prepareWithMeasurements();
  expect(turn.measurements).toEqual({
    ok: false, reason: 'context_too_large', retry: 'read_one_chart',
    charts: [{ chart: 'c2', title: 'Two', unit: 'people' }],
  });
  expect((await turn.call('chart_context', { chart: 'c1' })).ok).toBe(false);
  const page = await turn.call('chart_context', { chart: 'c2', limit: 2 });
  expect(page).toMatchObject({ ok: true, charts: [{ chart: 'c2', title: 'Two', field: 'group' }] });
  expect(page.focus).toEqual(turn.packet.focus);
  expect(left.reader).not.toHaveBeenCalled();
  app.resume('left');
  const resumed = app.prepare();
  app.resume('left');
  expect(turn.current()).toBe(false);
  expect(resumed.current()).toBe(true);
  await Promise.resolve();
  expect(update).toHaveBeenCalledTimes(2);
  expect(left.reader).toHaveBeenCalled();
  app.dispose();
});

it('does not let a suspended renderer erase an unrelated picture and retires all tools on full suspension', async () => {
  const { app, left, right } = fixture();
  app.suspend('left');
  const turn = await app.prepareWithMeasurements();
  expect(turn.measurements).toMatchObject({ ok: true, charts: [{ chart: 'c2' }] });
  const update = vi.fn();
  app.subscribe(update);
  left.detach();
  left.binding.attach(left.reader);
  left.binding.changed?.();
  await Promise.resolve();
  expect(update).not.toHaveBeenCalled();
  expect(left.reader).not.toHaveBeenCalled();
  expect(turn.current()).toBe(true);
  expect(turn.leaders('c2')).toMatchObject({ ok: true, measure: 0 });
  app.suspend('right');
  right.reader.mockClear();
  const quiet = await app.prepareWithMeasurements();
  expect(quiet.tools).toEqual([]);
  expect(quiet.system).not.toContain('point_at_mark');
  expect((await quiet.call('chart_context')).ok).toBe(false);
  expect(right.reader).not.toHaveBeenCalled();
  expect(turn.current()).toBe(false);
  app.resume('left');
  expect(quiet.current()).toBe(false);
  expect((await app.prepareWithMeasurements()).measurements).toMatchObject({ ok: true, charts: [{ chart: 'c1' }] });
  app.dispose();
});

it('cannot revive marks after a same-element, same-data remount', async () => {
  const { app, left } = fixture();
  const turn = await app.prepareWithMeasurements();
  expect(turn.leaders('c1').ok).toBe(true);
  left.detach();
  left.binding.attach(left.reader);
  left.detach();
  expect(turn.current()).toBe(false);
  expect(turn.leaders('c1').ok).toBe(false);
  expect((await app.prepareWithMeasurements()).current()).toBe(true);
  app.dispose();
});

it('cancels an unfinished measurement when the host changes the description grant, keeping mounted readers', async () => {
  const { app, left } = fixture();
  const pending = app.prepareWithMeasurements();
  app.reconfigure({ describeOnly: ['extra'] });
  await expect(pending).rejects.toThrow('View unavailable');
  expect(app.bar('left')).toBe(left.binding);
  const turn = await app.prepareWithMeasurements();
  expect(turn.measurements.ok).toBe(true);
  expect(() => app.reconfigure({ describeOnly: ['left'] })).toThrow('description-only');
  expect(turn.current()).toBe(false);
  app.dispose();
});

it('stops before reading the next chart if the first reader retires permission', async () => {
  const data = { revision: 1, omittedCharts: 0, charts };
  let grant: string | null = 'allowed';
  const app = createVizDashboardAssistant({ read: () => data, forTurn: () => data }, {
    charts, revision: () => grant,
  });
  const element = document.body.appendChild(document.createElement('div'));
  element.getBoundingClientRect = () => ({ width: 100, height: 60 }) as DOMRect;
  const frame = { element, marks: [], omitted: 0 };
  app.marks('left').attach(() => { grant = null; return frame; });
  const right = vi.fn(() => frame);
  app.marks('right').attach(right);
  await expect(app.prepareWithMeasurements()).rejects.toThrow('unavailable');
  expect(right).not.toHaveBeenCalled();
  app.dispose();
});

it('drops the pending answer if suspension races the host tool call, even after immediate resume', async () => {
  const { app } = fixture();
  const turn = app.prepare();
  const pending = turn.call('chart_context');
  app.suspend('left');
  app.resume('left');
  expect(await pending).toEqual({ ok: false, reason: 'refresh_context' });
  expect(turn.current()).toBe(false);
  expect(turn.leaders('c2').ok).toBe(false);
  const next = await app.prepareWithMeasurements();
  expect(next.measurements).toMatchObject({ ok: true, kind: 'full', charts: [{ chart: 'c1' }, { chart: 'c2' }] });
  app.dispose();
});
