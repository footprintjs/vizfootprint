// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import { viewFrameFor, type ViewFrameRequest } from '../adapter/frame.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { barRenderer, boxPlotRenderer, histogramRenderer, lineRenderer } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION } from './types.js';

const renderers = { bar: barRenderer, boxplot: boxPlotRenderer, histogram: histogramRenderer, line: lineRenderer };
const data = [1, 2, 3].map(n => ({ category: 'slot ' + n, x0: n - 1, x1: n, count: n, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4 }));

it.each(['bar', 'boxplot', 'histogram', 'line'] as const)('%s keeps the ordinary SVG and control behavior around the reference', async kind => {
  const encodings: Record<string, string> = kind === 'bar' ? { category: 'category', y: 'count' }
    : { x: kind === 'boxplot' ? 'category' : 'x0', y: 'count' };
  const dashboard = buildDashboard({ meta: { title: 'Examples' }, actors: { v: { label: 'Summary', actor: 'user' } },
    defaultTable: 's', data: { s: { rows: data } }, encodings: [{ viewId: 'v', chartKind: kind, channels: Object.keys(encodings), initial: encodings,
      frame: { y: { bounds: [0, 4], target: { value: 2, label: 'Goal' } } } }] } as never);
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const request = { viewId: 'v', chartKind: kind, table: 's', encodings, columns: store.getState().columns as ViewFrameRequest['columns'] };
  const frame = await viewFrameFor(session, { ...request, frame: store.getState().views[0]!.frame! });
  const ordinary = await viewFrameFor(session, { ...request, frame: { y: { bounds: [0, 4] } } });
  const el = document.createElement('div');
  const emit = vi.fn();
  const handle = renderers[kind]().mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit, hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  const state = { encodings, rows: data, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 500, height: 300 } };
  handle.update({ ...state, frame: ordinary });
  const before = el.innerHTML;
  handle.update({ ...state, frame });
  const svg = el.querySelector('svg[aria-label]')!;
  const guide = svg.querySelector('.vzf-y-target')!;
  expect(Number(guide.querySelector('line')!.getAttribute('y1'))).toBe(Number(guide.getAttribute('height')) / 2);
  const visible = svg.querySelector('.vzf-y-target-label')!;
  expect(visible.textContent).toBe('Goal: 2');
  expect((visible as SVGElement).style.pointerEvents).toBe('none');
  expect(svg.getAttribute('aria-label')).toContain(visible.textContent);
  if (kind === 'histogram') {
    const bin = svg.querySelectorAll('.vzf-histbar')[1]!;
    const ruleY = Number(guide.getAttribute('y')) + Number(guide.querySelector('line')!.getAttribute('y1'));
    expect(ruleY).toBe(Number(bin.getAttribute('y')));
    const floor = Number(svg.querySelector('.vzf-axis')!.getAttribute('y1'));
    expect(Number(bin.getAttribute('height'))).toBe(floor - ruleY);
  }
  if (kind === 'bar') {
    el.querySelector('[role=button]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(emit).toHaveBeenCalledTimes(1);
  }
  handle.update({ ...state, frame: ordinary });
  expect(el.innerHTML).toBe(before);
  handle.unmount();
});
