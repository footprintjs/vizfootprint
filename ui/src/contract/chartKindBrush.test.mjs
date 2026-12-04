// @vitest-environment jsdom
/**
 * x and mark | Prior catalog | Stock session outcome to advertise
 * Date on scatter or point | temporal brush | The declaration accepts dates, the drag is refused
 * Number on scatter or point | quantitative brush | The numeric interval lands
 * Date on line | temporal brush | The date-string interval lands
 */
import { expect, it, onTestFinished, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { createSessionView, sessionSource, viewFrameFor } from '../adapter/index.js';
import { emptySelection, lineRenderer, scatterRenderer, RENDERER_PROTOCOL_VERSION } from './index.js';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';

polyfillPointerEvent();

it.each([
  ['scatter', 'date'], ['point', 'date'], ['scatter', 'number'], ['point', 'number'], ['line', 'date'],
])('lists a %s brush on %s x when the stock gesture lands', async (kind, type) => {
  const values = type === 'date' ? ['2026-01-01', '2026-01-03', '2026-01-05'] : [10, 20, 30];
  const rows = values.map((x, i) => ({ x, y: i + 1 }));
  const encodings = { x: 'x', y: 'y' };
  const session = buildDashboard({
    meta: { title: 'Brush' }, defaultTable: 'samples',
    data: { samples: { rows, columns: { x: { type }, y: { type: 'number' } } } },
    actors: { mark: { actor: 'user', label: 'Mark' } },
    encodings: [{ viewId: 'mark', chartKind: kind, channels: ['x', 'y'], initial: encodings, frame: { x: { basis: 'table' } } }],
    capabilities: [{ viewId: 'mark', canProbe: true, encodings: ['interval'] }],
  }).createSession();
  const { charts: [chart] } = await vizAsTools(session, { chartKinds: true }).call('viz.chart_kinds', { kind });
  expect(chart.channels.find(channel => channel.channel === 'x').accepts).toContain(type);

  const store = createSessionView(sessionSource(session), { as: 'user' });
  onTestFinished(() => store.dispose());
  await store.refresh();
  const { views: [view], columns } = store.getState();
  const frame = await viewFrameFor(session, { viewId: 'mark', table: 'samples', chartKind: kind, encodings, columns, frame: view.frame });
  const scale = type === 'date' ? 'temporal' : 'quantitative';
  expect(frame.x.scale).toBe(scale);

  const emit = vi.fn();
  const renderer = kind === 'line' ? lineRenderer() : scatterRenderer();
  const el = document.createElement('div');
  const mount = renderer.mount(el, { viewId: 'mark', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit, hover() {}, reencodeRequest() {}, navigate() {} } });
  try {
    mount.update({ rows, encodings, frame, selection: emptySelection('mark'), hover: null, theme: {}, size: { width: 400, height: 300 } });
    const svg = el.querySelector('svg');
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 90 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 310 });
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 310 });
    expect(emit).toHaveBeenCalledTimes(1);
    const [gesture] = emit.mock.calls[0];
    expect(gesture.encoding.kind).toBe('interval');
    const applied = await store.emit('mark', gesture);
    await store.refresh();
    expect(store.getState().selections).toHaveLength(applied.ok ? 1 : 0);
    if (kind === 'line' || type === 'number') {
      expect(applied.ok).toBe(true);
      expect(gesture.rawValue.map(value => typeof value)).toEqual(type === 'date' ? ['string', 'string'] : ['number', 'number']);
    }
    expect(chart.intervalBrushScales.includes(scale)).toBe(applied.ok);
  } finally {
    mount.unmount();
  }
});
