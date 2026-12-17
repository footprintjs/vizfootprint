// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createPointIndex } from 'vizfootprint/interaction';
import { linkedDef, SALES } from '../../../../src/session/rowCount.fixture.js';
import { createSessionView, sessionSource, useViewInteractions } from '../../adapter/index.js';
import {
  applyDashboardUpdate,
  createDashboardContext,
  DashboardContextProvider,
} from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { bindPickCells } from '../../contract/pickCells.js';
import type { PickMode, PickRegion } from './types.js';

polyfillPointerEvent();
afterEach(cleanup);
const data = SALES.map((row) => ({ id: row.id, x: row.units, y: row.price, rowIds: [row.id], row }));
const config = { width: 500, height: 300, data, viewId: 'A' };
const base = { createIndex: createPointIndex, field: 'id', maxDistance: 1000, k: 2 };
const at = (el: Element) => ({
  clientX: Number(el.getAttribute('cx')),
  clientY: Number(el.getAttribute('cy')),
  pointerId: 1,
  button: 0,
});

it.each([false, true])('uses only a declared table key when selecting a mark (keyed %s)', async keyed => {
  const sales = keyed ? { rows: SALES, key: 'id' } : { rows: SALES };
  const session = buildDashboard({ ...linkedDef(), data: { sales } }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  function Chart() {
    const { chart } = useViewInteractions(view, 'A', { nearby: { ...base, k: 1 } });
    return <VizScatter {...config} {...chart} />;
  }
  const r = render(<Chart />);
  const slider = r.getByRole('slider', { name: /Select by nearest/ });
  fireEvent.focus(slider);
  await act(async () => { fireEvent.keyDown(slider, { key: 'Enter' }); });
  expect(session.log.records).toHaveLength(keyed ? 1 : 0);
  expect(r.getByRole('status').textContent).toMatch(keyed ? /1 row selected/ : /Declare a table key.*No change/);
});

it('previews without a step, commits once, sends a delta, then restores by identity at a different width', async () => {
  const session = buildDashboard(linkedDef()).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const dashboard = createDashboardContext({ includeHover: false });
  function Board({ mode, width = 500 }: { mode: PickMode; width?: number }) {
    const binding = useViewInteractions(view, 'A', { nearby: { ...base, mode } });
    return (
      <DashboardContextProvider context={dashboard} session={view}>
        <VizScatter {...config} {...binding.chart} width={width} />
        <VizScatter {...config} viewId="B" />
      </DashboardContextProvider>
    );
  }
  const r = render(<Board mode="nearest" />);
  const before = dashboard.read();
  const slider = r.getByRole('slider', { name: /Select by nearest/ });
  fireEvent.focus(slider);
  fireEvent.keyDown(slider, { key: 'ArrowRight' });
  expect(session.log.records).toHaveLength(0);
  expect(dashboard.read()).toBe(before);
  await act(async () => {
    fireEvent.keyDown(slider, { key: 'Enter' });
  });
  expect(session.log.records).toHaveLength(1);
  const chosen = dashboard.read();
  expect(r.getByRole('status').textContent).toBe('3 rows selected by nearest, including ties');
  expect(chosen.cursor).toBe(session.cursor());
  expect(chosen.charts[0]!.selections[0]).toMatchObject({ field: 'id', kind: 'match', effect: 'self' });
  expect(chosen.charts[0]!.details).toMatchObject({ recordedPick: 'nearest', selectedRows: 3, cutoffTies: true });
  const diff = dashboard.forTurn(before);
  expect(diff).toMatchObject({ kind: 'delta', changed: [{ index: 0 }] });
  expect(applyDashboardUpdate(before, diff)).toEqual(chosen);
  await act(async () => {
    await view.clear('A');
  });
  expect(dashboard.read().charts[0]!.selections).toEqual([]);
  expect(r.getByRole('status').textContent).toBe('No rows selected by this control');
  r.rerender(<Board mode="radius" width={670} />);
  await act(async () => {
    await view.seek(session.log.records[0]!.id);
  });
  expect(dashboard.read().charts[0]!.selections).toEqual(chosen.charts[0]!.selections);
  expect(dashboard.read().charts[0]!.details).toMatchObject({ pickMode: 'radius', recordedPick: 'nearest' });
  expect(session.log.records).toHaveLength(2);
  r.unmount();
  view.dispose();
});

it.each(['lasso', 'box', 'radius'] as const)(
  'owns %s drags, suppresses cancelled gestures and sends exactly one match',
  (mode) => {
    const onEmit = vi.fn();
    const r = render(<VizScatter {...config} nearby={{ ...base, mode }} onEmit={onEmit} />);
    const svg = r.container.querySelector('svg')!;
    const { clientX: x, clientY: y } = at(r.container.querySelectorAll('.vzf-dot')[5]!);
    const sample = (dx: number, dy: number) => ({ clientX: x + dx, clientY: y + dy, pointerId: 8, button: 0 });
    fireEvent.pointerDown(svg, sample(-8, -8));
    fireEvent.pointerCancel(svg, sample(-8, 8));
    fireEvent.pointerUp(svg, sample(8, 8));
    expect(onEmit).not.toHaveBeenCalled();
    fireEvent.pointerDown(svg, sample(-8, -8));
    fireEvent.pointerMove(svg, sample(8, -8));
    fireEvent.pointerMove(svg, sample(8, 8));
    if (mode === 'lasso') fireEvent.pointerMove(svg, sample(-8, 8));
    expect(onEmit).not.toHaveBeenCalled();
    fireEvent.pointerUp(svg, mode === 'lasso' ? sample(-8, -8) : sample(8, 8));
    expect(onEmit).toHaveBeenCalledTimes(1);
    expect(onEmit.mock.calls[0]![0]).toEqual({
      rawValue: { values: ['r6'] },
      encoding: { kind: 'match', field: 'id' },
    });
    expect(r.getByRole('status').textContent).toContain(mode);
  },
);

it('retains all line contributors, withholds incomplete groups and retires old region commands', () => {
  const emit = vi.fn(),
    bindRegion = vi.fn();
  const dots = [
    { at: 1, value: 1, rowIds: ['a'] },
    { at: 1, value: 3, rowIds: ['b'] },
    { at: 2, value: 3 },
  ];
  const props = {
    width: 500,
    height: 320,
    data: dots,
    onEmit: emit,
    nearby: { ...base, bindRegion, mode: 'box' as const },
  };
  const r = render(<VizLine {...props} />);
  const { clientX: x, clientY: y } = at(r.container.querySelector('.vzf-line-dot')!);
  const shape: PickRegion = { mode: 'box', box: { left: x - 2, right: x + 2, top: y - 2, bottom: y + 2 } };
  const choose = bindRegion.mock.calls[0]![0];
  act(() => {
    expect(choose(shape)).toBe(true);
  });
  expect(emit.mock.calls[0]![0].rawValue.values).toEqual(['a', 'b']);
  act(() => {
    expect(choose({ ...shape, box: { left: 0, top: 0, right: 500, bottom: 320 } })).toBe(false);
  });
  expect(emit).toHaveBeenCalledTimes(1);
  r.rerender(<VizLine {...props} width={650} />);
  expect(choose(shape)).toBe(false);
});

it('keeps a nearby row key separate from an identically named line category on tap and replay', async () => {
  const rows = [{ id: 'B', category: 'A', value: 1 }, { id: 'A', category: 'B', value: 2 }];
  const session = buildDashboard({
    data: { readings: { rows, key: 'id' } },
    actors: { line: { actor: 'user' } },
    encodings: [{ viewId: 'line', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'category', y: 'value' } }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const points = rows.map(({ id, category, value }) => ({ category, value, rowIds: [id] }));
  function Board({ readOnly = false }: { readOnly?: boolean }) {
    const { chart } = useViewInteractions(view, 'line', { readOnly, nearby: { createIndex: createPointIndex, field: 'id' } });
    return <VizLine {...chart} data={points} dateField="category" />;
  }
  const app = render(<Board />);
  const svg = app.container.querySelector('svg.vzf-line')!;
  const [a, b] = [...svg.querySelectorAll('.vzf-line-dot')].map(at);
  const expectRow = () => {
    expect(view.getState().selections[0]).toMatchObject({ field: 'id', value: { values: ['B'] } });
    expect(svg.querySelector('circle[r="6"]')?.getAttribute('cx')).toBe(String(a!.clientX));
    expect.soft(svg.querySelector('.vzf-line-dot.vzf-selected')).toBeNull();
  };
  await act(async () => {
    fireEvent.pointerDown(svg.querySelector('.vzf-line-dot')!, a);
    fireEvent.pointerUp(svg, a);
  });
  expectRow();
  app.rerender(<Board readOnly />);
  expectRow();
  expect(app.queryByRole('slider', { name: /Select by/ })).toBeNull();
  expect(session.log.records).toHaveLength(1);
  app.rerender(<Board />);
  const picked = session.cursor()!;
  await act(async () => {
    const blank = { ...b, clientY: 140 };
    fireEvent.pointerDown(svg, blank);
    fireEvent.pointerUp(svg, blank);
  });
  expect(view.getState().selections[0]).toMatchObject({ field: 'category', value: 'B' });
  expect(svg.querySelector('.vzf-line-dot.vzf-selected')?.getAttribute('cx')).toBe(String(b!.clientX));
  expect(svg.querySelector('circle[r="6"]')).toBeNull();
  await act(async () => { await view.seek(picked); });
  expectRow();
  expect(session.log.records).toHaveLength(2);
  app.unmount();
  view.dispose();
});

it('preserves typed keys and rejects ambiguous, missing and mismatched identities', () => {
  const opt = bindPickCells(base, [{ id: 1 }, { id: '01' }, { id: 2 }, { id: '2' }]);
  expect(opt?.cells?.(['1', '01'])).toEqual([1, '01']);
  expect(opt?.cells?.(['2'])).toBeUndefined();
  expect(opt?.cells?.(['missing'])).toBeUndefined();
  expect(bindPickCells(base, [{ id: 1 }], 'other')?.cells?.(['1'])).toBeUndefined();
  expect(bindPickCells(undefined, [])).toBeUndefined();
});

it('announces a confirmed region separately from a preview and withholds its keys from restricted context', async () => {
  const session = buildDashboard(linkedDef()).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const context = createDashboardContext({ includeValues: false });
  function Board() {
    const { chart } = useViewInteractions(view, 'A', { nearby: { ...base, mode: 'radius', maxDistance: 1 } });
    return <DashboardContextProvider context={context} session={view}>
      <VizScatter {...config} {...chart} />
    </DashboardContextProvider>;
  }
  const app = render(<Board />);
  const slider = app.getByRole('slider', { name: /Select by radius/ });
  fireEvent.focus(slider);
  await act(async () => { fireEvent.keyDown(slider, { key: 'Enter' }); });
  const reading = context.read().charts[0]!;
  expect(reading.selections[0]!.value).toBeUndefined();
  expect(reading.details?.recordedPick).toBe('radius');
  expect(app.getByRole('status').textContent).toMatch(/^\d+ rows? selected by radius$/);
  app.unmount();
  view.dispose();
});

it('takes the key from the addressed layer and refuses the bare frame and a conflicting declaration', async () => {
  const rows = [{ id: 'a', ticket: 'b', x: 1, y: 2 }, { id: 'b', ticket: 'a', x: 2, y: 3 }];
  const session = buildDashboard({
    data: { source: { rows, key: 'id' }, more: { rows, key: 'ticket' } },
    defaultTable: 'source',
    actors: { plot: { actor: 'user' }, sheet: { actor: 'user' } },
    encodings: [{ viewId: 'plot', chartKind: 'point', channels: ['x', 'y'], layers: [
      { layerId: 'details', table: 'more', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } },
    ] }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const points = rows.map(({ x, y, ticket }) => ({ id: 'mark-' + x, x, y, rowIds: [ticket] }));
  function Board({ address, field }: { address: string; field: string }) {
    const { chart } = useViewInteractions(view, address, {
      nearby: { createIndex: createPointIndex, field, idField: field, cells: ids => ids },
    });
    return <VizScatter {...chart} data={points} width={500} height={300} />;
  }
  const app = render(<Board address="plot" field="id" />);
  const press = () => act(async () => {
    const dot = app.container.querySelector('.vzf-dot')!;
    fireEvent.pointerDown(dot, at(dot));
    fireEvent.pointerUp(dot.closest('svg')!, at(dot));
  });
  await press();
  app.rerender(<Board address="plot~details" field="id" />);
  await press();
  expect(session.log.records).toHaveLength(0);
  expect(session.gaps()).toEqual([]);
  app.rerender(<Board address="plot~details" field="ticket" />);
  await press();
  expect(session.log.records).toHaveLength(1);
  expect(await session.selectedRows('more')).toEqual([rows[0]]);
  app.unmount();
  view.dispose();
});
