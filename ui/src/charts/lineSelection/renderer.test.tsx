// @vitest-environment jsdom
import { fireEvent } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { viewFrameFor } from '../../adapter/frame.js';
import { lineRenderer, layeredRenderer } from '../../contract/renderers.js';
import { selectionForView } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION } from '../../contract/types.js';
import type { ChartEmission } from 'vizfootprint/selection';

// case | today | opt-in
// tap on a drawn series / Enter or Space | x gesture / no control | one typed series point
// blank tap or drag starting on a line | x slot/range | same x selection
// ambiguous or unbound identity | ordinary marks | marks and x gestures, no series control
const encodings = { x: 'slot', y: 'value', color: 'team' };
const rows = [true, false].flatMap((team, i) => ['A', 'B', 'C'].map((slot, j) => ({ slot, team, cohort: team, value: i * 4 + j })));
const cases = [{ typed: true, input: 'pointer' }, { typed: true, input: 'Enter' }, { typed: false, input: ' ' }];

it.each(cases)('commits the typed series and reads it back, typed=$typed input=$input', async ({ typed, input }) => {
  const frame = { x: { basis: 'table' } } as const;
  const columns = { slot: { type: 'string' }, value: { type: 'number' }, team: { type: 'boolean' }, cohort: { type: 'boolean' } } as const;
  const dashboard = buildDashboard({
    meta: { title: 'Series' }, defaultTable: 'data', data: { data: { rows, ...(typed ? { columns } : {}) } },
    actors: { v: { actor: 'user', label: 'Chart' } }, encodings: [{ viewId: 'v', chartKind: 'line', channels: Object.keys(encodings), initial: encodings, frame }],
  });
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  const renderer = lineRenderer({ selectSeries: true, legend: false });
  const el = document.createElement('div');
  let pending: Promise<unknown> | undefined;
  const emit = vi.fn((emission: ChartEmission) => { pending = store.emit('v', emission); });
  const handle = renderer.mount(el, {
    viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit, hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() }
  });
  try {
    await store.refresh();
    const folded = await viewFrameFor(session, { viewId: 'v', chartKind: 'line', encodings, table: 'data', columns: store.getState().columns, frame });
    const paint = () => handle.update({
      rows, encodings, frame: folded, selection: selectionForView(store.getState().selections, 'v'),
      size: { width: 350, height: 260 }, hover: null, theme: {}
    });
    paint();
    const group = el.querySelector('[aria-label="Select series false"]')!;
    const svg = el.querySelector('svg')!;
    if (input === 'pointer') {
      fireEvent(group.querySelector('path')!, new MouseEvent('pointerdown', { bubbles: true, clientX: 100 }));
      fireEvent(svg, new MouseEvent('pointerup', { bubbles: true, clientX: 101 }));
    } else fireEvent.keyDown(group, { key: input });
    await pending; await store.refresh(); paint();
    expect(emit.mock.calls).toEqual([[{ rawValue: false, encoding: { kind: 'point', field: 'team' } }]]);
    expect(store.getState().selections).toMatchObject([{ viewId: 'v', kind: 'point', field: 'team', value: false }]);
    expect(group.getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[aria-label="Select series true"]')!.classList.contains('vzf-dim')).toBe(true);
    const restored = dashboard.createSession({ as: 'user' });
    expect(await restored.replay(JSON.parse(JSON.stringify(session.log.records)))).toMatchObject({ ok: true, landed: 1 });
    const restoredView = createSessionView(sessionSource(restored), { as: 'user' });
    try {
      await restoredView.refresh();
      const savedSelection = selectionForView(restoredView.getState().selections, 'v');
      handle.update({ rows, encodings, frame: folded, selection: savedSelection, size: { width: 350, height: 260 }, hover: null, theme: {} });
      expect(group.getAttribute('aria-pressed')).toBe('true');
      expect(restoredView.getState().selections).toEqual(store.getState().selections);
    } finally { restoredView.dispose(); }
    fireEvent.keyDown(group, { key: 'Enter' });
    await pending; await store.refresh(); paint();
    expect(store.getState().selections).toEqual([]);
    expect(group.getAttribute('aria-pressed')).toBe('false');

    await store.emit('v', { rawValue: false, encoding: { kind: 'point', field: 'team' } });
    await store.reencode('v', 'color', 'cohort');
    await store.refresh();
    const current = store.getState();
    const rebound = current.encodings.v!;
    expect(rebound.color).toBe('cohort');
    const reboundFrame = await viewFrameFor(session, { viewId: 'v', chartKind: 'line', encodings: rebound, table: 'data', columns: current.columns, frame });
    handle.update({ rows, encodings: rebound, frame: reboundFrame, selection: selectionForView(current.selections, 'v'), size: { width: 350, height: 260 }, hover: null, theme: {} });
    expect(group.getAttribute('aria-pressed')).toBe('false');
    fireEvent.keyDown(group, { key: 'Enter' });
    await pending;
    await store.refresh();
    expect(store.getState().selections).toMatchObject([{ viewId: 'v', field: 'cohort', value: false }]);
  } finally { handle.unmount(); store.dispose(); }
});

it.each([
  [lineRenderer(), false], [lineRenderer({ selectSeries: true }), true],
  [layeredRenderer({ layers: { v: { kind: 'line', selectSeries: true } } }), true],
] as const)('advertises the bound series highlight capability', (renderer, expected) => {
  const handle = renderer.mount(document.createElement('div'), {
    protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v',
    callbacks: { emit: vi.fn(), navigate: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn() }
  });
  try { expect(handle.hello.capabilities.canHighlight).toBe(expected); } finally { handle.unmount(); }
});
