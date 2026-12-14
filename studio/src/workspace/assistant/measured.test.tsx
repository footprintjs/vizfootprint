// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { DashboardContextProvider, createDashboardContext } from 'vizfootprint-ui/context';
import { VizBar } from 'vizfootprint-ui/bar';
import { createWorkspaceAssistant, type WorkspaceAssistant } from './index.js';

afterEach(() => {
  cleanup();
  delete (document as { elementFromPoint?: unknown }).elementFromPoint;
});

function mount(workspace: WorkspaceAssistant, id: string, count: number) {
  const charts = ['area', 'trend'].map(viewId => ({ viewId, field: 'district', title: viewId, unit: 'reports' }));
  const context = createDashboardContext();
  const state = { count, cursor: 0, version: 'dataset', scope: 'private-viewer' };
  const app = workspace.bind(id, context, {
    charts, revision: () => String(state.cursor), scope: () => state.scope,
  });
  const chart = () =>
    <DashboardContextProvider context={context} cursor={state.cursor} dataVersion={state.version}>
      {charts.map(({viewId, field}) => <VizBar key={viewId} viewId={viewId} field={field}
        screen={app.bar(viewId)} onEmit={vi.fn()} data={[
          { category: 'North', count: viewId === 'area' ? state.count : 7 },
          { category: 'East', count: 9 },
        ]} />)}
    </DashboardContextProvider>;
  const { container, rerender } = render(chart());
  for (const svg of container.querySelectorAll('svg')) {
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 340 }) as DOMRect;
  }
  return { app, state, container, redraw: () => rerender(chart()) };
}

it('keeps unchanged descriptions and changed measurements independent across turns', async () => {
  const workspace = createWorkspaceAssistant();
  const { app, state, redraw } = mount(workspace, 'a', 4);
  workspace.activate('a');
  const first = await app.prepareWithMeasurements(true);
  expect(first.packet.kind).toBe('full');
  expect(first.measurements).toMatchObject({ kind: 'full' });
  expect(JSON.stringify(first)).not.toContain('private-viewer');
  first.acknowledge();
  redraw();
  const same = await app.prepareWithMeasurements(true);
  expect(same.packet).toMatchObject({kind: 'delta', changed: []});
  expect(same.measurements).toMatchObject({kind: 'delta', changes: []});
  same.acknowledge();
  state.count = 6;
  redraw();
  expect(same.commit(vi.fn())).toBe(false);
  const updated = await app.prepareWithMeasurements(true);
  expect(updated.packet).toMatchObject({ kind: 'delta', changed: [] });
  expect(updated.measurements).toMatchObject({ kind: 'delta', changes: [{ index: 0, measure: 6 }] });
  updated.acknowledge();
  state.cursor++;
  redraw();
  expect((await app.prepareWithMeasurements(true)).packet).toMatchObject({kind: 'delta', cursor: 1});
  workspace.dispose();
});

it.each(['lost', 'no acknowledgement', 'grant', 'dataset', 'reset'])(
  'sends both full packets for %s', async reason => {
    const workspace = createWorkspaceAssistant();
    const { app, state, redraw } = mount(workspace, 'a', 4);
    workspace.activate('a');
    const first = await app.prepareWithMeasurements();
    if (reason !== 'no acknowledgement') first.acknowledge();
    if (reason === 'grant') state.scope = 'new';
    if (reason === 'dataset') state.version = 'changed';
    if (reason === 'reset') workspace.reset('a');
    redraw();
    const next = await app.prepareWithMeasurements(reason !== 'lost');
    expect(next.packet.kind).toBe('full');
    expect(next.measurements).toMatchObject({ kind: 'full' });
    workspace.dispose();
  },
);

it('isolates identical chart IDs in visible panes, retiring pending reads, old marks and the cue', async () => {
  const workspace = createWorkspaceAssistant();
  const { app: left, container } = mount(workspace, 'a', 4);
  const { app: right } = mount(workspace, 'b', 12);
  workspace.activate('a');
  document.elementFromPoint = () => container.querySelector('svg')!;
  const before = await left.prepareWithMeasurements();
  const data = before.measurements;
  if (!data.ok || data.kind !== 'full') throw Error('missing evidence');
  const point = { snapshot: data.snapshot, mark: data.marks[0]!.mark };
  expect(await before.call('point_at_mark', point)).toMatchObject({ display: 'shown' });
  expect(left.cueShowing()).toBe(true);
  before.acknowledge();
  workspace.activate('b');
  expect(left.cueShowing()).toBe(false);
  await expect(left.prepareWithMeasurements()).rejects.toThrow('unavailable');
  const other = await right.prepareWithMeasurements(true);
  expect(other.measurements).toMatchObject({kind: 'full'});
  if (!other.measurements.ok || other.measurements.kind !== 'full') throw Error('missing evidence');
  expect(other.measurements.marks[0]?.measure).toBe(12);
  expect(await other.call('point_at_mark', point)).toMatchObject({ reason: 'refresh_context' });
  const slow = right.prepareWithMeasurements();
  workspace.activate('a');
  await expect(slow).rejects.toThrow('unavailable');
  expect(await before.call('chart_context')).toMatchObject({ reason: 'refresh_context' });
  const back = await left.prepareWithMeasurements(true);
  expect(back.packet.kind).toBe('full');
  expect(back.measurements).toMatchObject({kind: 'full'});
  expect(await back.call('point_at_mark', point)).toMatchObject({ reason: 'refresh_context' });
  workspace.dispose();
});

it('rejects a switch at the boundary between measurement and handoff', async () => {
  const workspace = createWorkspaceAssistant();
  const { app } = mount(workspace, 'a', 4);
  workspace.activate('a');
  const handoff = app.prepareWithMeasurements();
  // Let the native measurement and turn promises settle before the caller consumes the turn.
  await Promise.resolve();
  await Promise.resolve();
  workspace.activate(null);
  await expect(handoff).rejects.toThrow('unavailable');
  workspace.dispose();
});
