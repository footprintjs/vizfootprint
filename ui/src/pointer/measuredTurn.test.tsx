// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { DashboardContextProvider, applyDashboardUpdate, createDashboardContext } from '../chartContext/index.js';
import { VizBar } from '../charts/VizBar.js';
import { createVizDashboardAssistant } from './index.js';

const charts = ['left', 'right'].map(viewId => ({ viewId, field: 'area', title: viewId, unit: 'ms' }));
afterEach(() => {
  cleanup();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

function fixture(scoped = true) {
  const dashboard = createDashboardContext();
  const host = { version: 'set A', cursor: 0, grant: 'viewer-A' as string | null, count: 4, selection: null as string | null };
  const assistant = createVizDashboardAssistant(dashboard, {
    charts, pages: true, revision: () => String(host.cursor), ...(scoped && { scope: () => host.grant }),
  });
  const emit = vi.fn();
  const picture = () =>
    <DashboardContextProvider context={dashboard} cursor={host.cursor} dataVersion={host.version}>
      {charts.map(({ viewId, field }) =>
        <VizBar key={viewId} viewId={viewId} field={field} screen={assistant.bar(viewId)} onEmit={emit}
          selected={viewId === 'left' ? host.selection : null}
          data={[{ category: 'North', count: viewId === 'left' ? host.count : 7 }, { category: 'South', count: 9 }]} />)}
    </DashboardContextProvider>;
  const { container, rerender } = render(picture());
  for (const svg of container.querySelectorAll('svg')) {
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 340 }) as DOMRect;
  }
  document.elementFromPoint = () => container.querySelector('svg')!;
  return { assistant, dashboard, host, emit, redraw: () => rerender(picture()) };
}

describe('combined assistant turns', () => {
  it('uses the retained chain across gestures, replaces all IDs and refuses the old point', async () => {
    const { assistant, host, redraw, emit, dashboard } = fixture();
    const first = await assistant.prepareWithMeasurements();
    const start = first.measurements;
    if (!start.ok || start.kind !== 'full') throw Error('expected the first measurements');
    expect(first.packet.kind).toBe('full');
    expect(first.system).toContain('Measurements change independently');
    expect(first.system).toContain('markIds.length');
    expect(JSON.stringify(first)).not.toContain(host.grant);
    first.acknowledge();
    host.selection = 'North';
    host.cursor++;
    redraw();
    expect(first.current()).toBe(false);
    const second = await assistant.prepareWithMeasurements(true);
    expect(second.packet).toMatchObject({ kind: 'delta', cursor: 1, changed: [{ index: 0 }] });
    expect(applyDashboardUpdate(applyDashboardUpdate(undefined, first.packet), second.packet)).toEqual(dashboard.read());
    const fresh = second.measurements;
    if (!fresh.ok || fresh.kind !== 'delta') throw Error('expected a delta');
    expect(fresh.base).toBe(start.snapshot);
    expect(fresh.changes).toMatchObject([{ index: 0, label: 'North', outline: 'selected' }]);
    expect(fresh.markIds).toHaveLength(start.marks.length);
    const point = (snapshot: string, mark: string) => second.call('point_at_mark', { snapshot, mark });
    expect(await point(start.snapshot, start.marks[0]!.mark)).toMatchObject({ reason: 'refresh_context' });
    expect(await point(fresh.snapshot, fresh.markIds[0]!)).toMatchObject({ display: 'shown' });
    expect(emit).not.toHaveBeenCalled();
    assistant.dispose();
  });

  it('invalidates an answer to a value-only change even with the same description and picture ID', async () => {
    const { assistant, dashboard, host, redraw } = fixture();
    const previous = await assistant.prepareWithMeasurements();
    previous.acknowledge();
    const description = dashboard.read();
    host.count = 6;
    redraw();
    expect(dashboard.read()).toBe(description);
    expect(previous.current()).toBe(false);
    const next = await assistant.prepareWithMeasurements(true);
    expect(next.packet).toMatchObject({ kind: 'delta', changed: [] });
    expect(next.measurements).toMatchObject({ kind: 'delta', changes: [{ index: 0, measure: 6 }] });
    next.acknowledge();
    const repeat = await assistant.prepareWithMeasurements(true);
    expect(repeat.measurements).toMatchObject({ kind: 'delta', changes: [] });
    expect(await repeat.call('chart_context')).toMatchObject({ ok: true });
    host.count = 4;
    redraw();
    expect(await repeat.call('chart_context')).toMatchObject({ reason: 'refresh_context' });
    assistant.dispose();
  });

  it.each(['grant', 'dataset', 'lost', 'unacknowledged', 'implicit scope', 'reset'])(
    'starts both chains fresh after %s', async reason => {
      const { assistant, host, redraw } = fixture(reason !== 'implicit scope');
      const turn = await assistant.prepareWithMeasurements(true);
      if (reason !== 'unacknowledged') turn.acknowledge();
      if (reason === 'grant') host.grant = 'viewer-B';
      if (reason === 'dataset') host.version = 'set B';
      if (reason === 'implicit scope') host.cursor++;
      if (reason === 'reset') assistant.reset();
      redraw();
      const next = await assistant.prepareWithMeasurements(reason !== 'lost');
      expect(next.packet.kind).toBe('full');
      expect(next.measurements).toMatchObject({ kind: 'full' });
      assistant.dispose();
    },
  );

  it('retires revoked and superseded preparations without erasing the latest acknowledgement', async () => {
    const { assistant, host } = fixture();
    const slow = assistant.prepareWithMeasurements();
    const turn = await assistant.prepareWithMeasurements();
    turn.acknowledge();
    await expect(slow).rejects.toThrow('unavailable');
    const next = await assistant.prepareWithMeasurements(true);
    expect(next.measurements).toMatchObject({ kind: 'delta' });
    next.acknowledge();
    host.cursor++;
    expect(next.current()).toBe(false);
    host.grant = null;
    expect(next.current()).toBe(false);
    host.grant = 'viewer-A';
    expect(next.current()).toBe(false);
    const restart = await assistant.prepareWithMeasurements(true);
    expect(restart.packet.kind).toBe('full');
    expect(restart.measurements).toMatchObject({ kind: 'full' });
    host.grant = null;
    await expect(assistant.prepareWithMeasurements()).rejects.toThrow('unavailable');
    assistant.dispose();
  });

  it('reports unavailable measurements, then verifies late mount, throwing reader and detach', async () => {
    const dashboard = createDashboardContext();
    const assistant = createVizDashboardAssistant(dashboard, { charts: charts.slice(0, 1), revision: () => 'v' });
    const missing = await assistant.prepareWithMeasurements();
    expect(missing.measurements).toEqual({ ok: false, reason: 'unavailable' });
    const element = document.createElement('div');
    document.body.append(element);
    element.getBoundingClientRect = () => ({ width: 80, height: 90 }) as DOMRect;
    let broken = false;
    const detach = assistant.marks('left').attach(() => {
      if (broken) throw Error('reader missing');
      return { element, marks: [], omitted: 0 };
    });
    const valid = await assistant.prepareWithMeasurements(true);
    expect(valid.measurements).toMatchObject({ kind: 'full' });
    broken = true;
    expect(valid.current()).toBe(false);
    broken = false;
    const lazy = assistant.prepare();
    expect(await lazy.call('chart_context')).toMatchObject({ ok: true });
    detach();
    expect(lazy.current()).toBe(false);
    assistant.dispose();
    element.remove();
  });
});

it.each([true, false])('preserves earlier evidence across page reads, including correctable errors (eager %s)', async eager => {
  const { assistant, host, redraw } = fixture();
  const turn = eager ? await assistant.prepareWithMeasurements() : assistant.prepare();
  if (!eager) expect(await turn.call('chart_context', { chart: 'c1', limit: 1 })).toMatchObject({ ok: true });
  const other = await turn.call('chart_context', { chart: 'c2', limit: 1 });
  expect(other).toMatchObject({ ok: true });
  const mistake = await turn.call('chart_context', { chart: 'c2', offset: 20, limit: 1 });
  expect(mistake).toMatchObject({ ok: false, reason: 'bad_arguments' });
  expect(turn.current()).toBe(true);
  expect(await turn.call('point_at_mark', { snapshot: other.snapshot, mark: 'old' }))
    .toMatchObject({ reason: 'refresh_context' });
  expect(await turn.call('chart_context', { chart: 'c2', offset: 1, limit: 1 })).toMatchObject({ ok: true });
  host.count = 6;
  redraw();
  expect(turn.current()).toBe(false);
  expect(await turn.call('chart_context', { chart: 'c2', limit: 1 })).toMatchObject({ reason: 'refresh_context' });
  assistant.dispose();
});

it('does not accept a transient different value returned by a repeat custom reader', async () => {
  const assistant = createVizDashboardAssistant(createDashboardContext(), {
    charts: charts.slice(0, 1), revision: () => 'v',
  });
  const element = document.body.appendChild(document.createElement('div'));
  const dot = element.appendChild(document.createElement('span'));
  dot.getBoundingClientRect = element.getBoundingClientRect = () => ({ width: 10, height: 10 }) as DOMRect;
  let readsToChange = 0;
  assistant.marks('left').attach(() => ({
    element, omitted: 0, marks: [{
      element: dot, label: 'North', key: 'A', outline: 'none',
      // Keep both preflight and subsequent checks stable. Only the actual read changes.
      measure: --readsToChange === 0 ? 999 : 5,
    }],
  }));
  const turn = await assistant.prepareWithMeasurements();
  expect(turn.measurements).toMatchObject({ marks: [{ measure: 5 }] });
  readsToChange = 2;
  expect(await turn.call('chart_context')).toMatchObject({ ok: false, reason: 'refresh_context' });
  expect(turn.current()).toBe(false);
  assistant.dispose();
  element.remove();
});

it('rechecks sharing after a renderer callback and discards both chains on revocation', async () => {
  let scope: string | null = 'viewer';
  let revoke = false;
  const assistant = createVizDashboardAssistant(createDashboardContext(), {
    charts: charts.slice(0, 1), revision: () => 'v', scope: () => scope,
  });
  const element = document.body.appendChild(document.createElement('div'));
  element.getBoundingClientRect = () => ({ width: 12, height: 12 }) as DOMRect;
  assistant.marks('left').attach(() => {
    if (revoke) scope = null;
    return { element, marks: [], omitted: 0 };
  });
  const turn = await assistant.prepareWithMeasurements();
  turn.acknowledge();
  revoke = true;
  expect(turn.current()).toBe(false);
  scope = 'viewer';
  revoke = false;
  expect(turn.current()).toBe(false);
  expect((await assistant.prepareWithMeasurements(true)).measurements).toMatchObject({ kind: 'full' });
  assistant.dispose();
  element.remove();
});
