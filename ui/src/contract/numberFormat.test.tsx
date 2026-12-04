// @vitest-environment jsdom
/**
 * | Case | Standard display | With a host formatter |
 * | --- | --- | --- |
 * | Numeric x or y, typed or inferred | Default tick text | Units on that axis; same coordinates |
 * | Date or category axis | Date or category labels | Same labels; numeric formatter never called |
 * | Table cell, value or missing | String or em dash | Per-column text and classes; same sort and selection |
 * | Options omitted | Ordinary chart and table | Same output |
 */
import { flushSync } from 'react-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import { frameFor, viewFrameFor } from '../adapter/frame.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { layeredRenderer, scatterRenderer, tableRenderer } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer } from './types.js';

const dispose: (() => void)[] = [];
afterEach(() => {
  for (const fn of dispose.splice(0)) fn();
});
const rows = [
  { id: 10, t: 12, n: 4 },
  { id: 2, t: 2, n: 8 },
  { id: 3, t: 4, n: null },
];
const encodings = { x: 't', y: 'n' };
function mount(renderer: Renderer) {
  const el = document.createElement('div');
  const emit = vi.fn();
  const handle = renderer.mount(el, {
    viewId: 'v',
    protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit, hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() },
  });
  dispose.push(() => handle.unmount());
  return { el, handle, emit };
}
const state = {
  rows,
  encodings,
  size: { width: 500, height: 300 },
  selection: emptySelection('v'),
  hover: null,
  theme: {},
};

it.each([true, false])(
  'formats the numeric x ticks without moving the points (declared columns %s)',
  async (typed) => {
    const session = buildDashboard({
      meta: { title: 'Measurements' },
      actors: { v: { actor: 'user', label: 'Time' } },
      defaultTable: 's',
      data: {
        s: {
          rows,
          ...(typed
            ? { columns: { t: { type: 'number' }, n: { type: 'number' }, id: { type: 'number' } } }
            : {}),
        },
      },
      encodings: [
        {
          viewId: 'v',
          chartKind: 'scatter',
          channels: ['x', 'y'],
          initial: encodings,
          frame: { x: { bounds: [0, 12] } },
        },
      ],
    }).createSession({ as: 'user' });
    const store = createSessionView(sessionSource(session), { as: 'user' });
    await store.refresh();
    const s = store.getState();
    const frame = await viewFrameFor(session, {
      viewId: 'v',
      table: 's',
      chartKind: 'scatter',
      encodings,
      frame: s.views[0]!.frame!,
      columns: s.columns,
    });
    const answer = await session.viewQuery({ viewId: 'v' });
    if (!answer.ok) throw new Error('The measurement table could not be read');
    const draw = (renderer: Renderer) => {
      const chart = mount(renderer);
      chart.handle.update({ ...state, rows: answer.rows, frame });
      return chart.el;
    };
    const ordinary = draw(scatterRenderer());
    const formatted = draw(scatterRenderer({ tickFormat: { x: (n) => n + ' ps' } }));
    const labels = (e: Element, side: string) =>
      [...e.querySelectorAll('[data-axis-orient="' + side + '"] text')].map((t) => t.textContent);
    expect(labels(formatted, 'bottom').length).toBeGreaterThan(1);
    expect(labels(formatted, 'bottom').every((t) => t?.endsWith(' ps'))).toBe(true);
    expect(labels(formatted, 'left')).toEqual(labels(ordinary, 'left'));
    expect(formatted.querySelector('svg')!.getAttribute('aria-label')).toContain('ps');
    const points = (e: Element) =>
      [...e.querySelectorAll('.vzf-dot')].map((p) => [p.getAttribute('cx'), p.getAttribute('cy')]);
    expect(points(formatted)).toHaveLength(3);
    expect(points(formatted)).toEqual(points(ordinary));
  },
);

it('formats table text and missing cells while sorting and selecting the raw values', () => {
  const chart = mount(
    tableRenderer({
      columns: ['id', 'n'],
      labels: { n: 'Duration' },
      columnDisplay: {
        id: { format: (v) => '#' + v },
        n: {
          format: (v) => v + ' ps',
          missingText: 'unmeasured',
          className: (v) => (v == null ? 'missing' : 'duration'),
        },
      },
      rowClassName: (r) => (r.id === 2 ? 'special' : undefined),
    }),
  );
  chart.handle.update(state);
  const bodyRows = () => [...chart.el.querySelectorAll<HTMLTableRowElement>('tbody tr')];
  expect(bodyRows().map((r) => r.cells[1]!.textContent)).toEqual(['4 ps', '8 ps', 'unmeasured']);
  expect(bodyRows()[2]!.cells[1]!.className).toBe('missing');
  flushSync(() => chart.el.querySelector('th')!.click());
  expect(bodyRows().map((r) => r.cells[0]!.textContent)).toEqual(['#2', '#3', '#10']);
  expect(chart.el.querySelector('th')!.getAttribute('aria-sort')).toBe('ascending');
  expect(bodyRows()[0]!.className).toContain('vzf-table-row special');
  expect(bodyRows()[0]!.cells[1]!.className).toBe('vzf-mono duration');
  bodyRows()[0]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(chart.emit.mock.calls[0]![0]).toMatchObject({
    rawValue: 2,
    encoding: { kind: 'point', field: 'id' },
  });
  const ordinary = mount(tableRenderer({ columns: ['id', 'n'] }));
  ordinary.handle.update(state);
  expect(ordinary.el.querySelector('tbody')!.textContent).toBe('104283—');
});

it('uses the frame formatter on a shared axis and each layer’s formatter on its own scale', async () => {
  const layers = ['t', 'n'].map((field) => ({
    layerId: field,
    table: 's',
    chartKind: 'point',
    channels: ['x', 'y'],
    initial: { x: 'id', y: field },
  }));
  const session = buildDashboard({
    meta: { title: 'Two scales' },
    defaultTable: 's',
    actors: { v: { actor: 'user', label: 'Measurements' } },
    data: { s: { rows } },
    encodings: [
      {
        viewId: 'v',
        chartKind: 'scatter',
        channels: ['x', 'y'],
        initial: { x: 'id', y: 't' },
        layers,
        frame: { x: { mode: 'shared' }, y: { mode: 'independent' } },
      },
    ],
  }).createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const s = store.getState();
  const mountedLayers = layers.map((l) => ({ ...l, encodings: l.initial, rows }));
  const frame = await frameFor(session, {
    viewId: 'v',
    layers: mountedLayers,
    columns: s.columns,
    frame: s.views[0]!.frame!,
  });
  const chart = mount(
    layeredRenderer({
      tickFormat: { x: (n) => n + ' ns', y: (n) => n + ' ps' },
      layers: { t: { kind: 'point' }, n: { kind: 'point', tickFormat: { y: (n) => n + ' V' } } },
    }),
  );
  chart.handle.update({ ...state, frame, layers: mountedLayers });
  const labels = (where: string) =>
    [...chart.el.querySelectorAll(where + ' text.vzf-tick')].map((el) => el.textContent);
  for (const [selector, unit] of [
    ['.vzf-frame-guide [data-axis-orient="bottom"]', ' ns'],
    ['[data-layer="t"] [data-axis-orient="left"]', ' ps'],
    ['[data-layer="n"] [data-axis-orient="right"]', ' V'],
  ]) {
    const words = labels(selector!);
    expect(words.length).toBeGreaterThan(1);
    expect(words.every((t) => t!.endsWith(unit!))).toBe(true);
  }
});

it('keeps the ordinary cell value for an undecorated field and accepts empty text as a display choice', () => {
  const chart = mount(
    tableRenderer({
      columns: ['toString', 'n', 'extra'],
      columnDisplay: { n: { format: () => '', missingText: '' }, extra: { className: () => '' } },
      rowClassName: () => '',
    }),
  );
  chart.handle.update({
    ...state,
    rows: [
      { id: 'a', toString: 'original', n: null, extra: null },
      { id: 'b', toString: 'second', n: 0 },
    ],
  });
  expect([...chart.el.querySelectorAll('td')].map((e) => e.textContent)).toEqual([
    'original',
    '',
    '—',
    'second',
    '',
    '—',
  ]);
});
