// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { frameFor, viewFrameFor, type ViewFrameRequest } from '../adapter/frame.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { layeredRenderer, lineRenderer } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION } from './types.js';

const rows = [1, 2, 8, 11].map(x => ({ x, y: x + 1 }));
const encodings = { x: 'x', y: 'y' };
const layers = ['first', 'second'].map(layerId => ({
  layerId, table: 'data', chartKind: 'line', channels: ['x','y'], initial: encodings,
}));
const cases = [
  { typed: false, stacked: false }, { typed: true, stacked: false },
  { typed: false, stacked: true }, { typed: true, stacked: true },
];

it.each(cases)('passes dot modes to the drawn line (typed=$typed, layered=$stacked)', async ({ typed, stacked }) => {
  const frame: NonNullable<ViewFrameRequest['frame']> = stacked
    ? { x: { mode: 'shared' }, y: { mode: 'shared' } }
    : { x: { basis: 'table' } };
  const columns = { x: { type: 'number' as const }, y: { type: 'number' as const } };
  const session = buildDashboard({
    meta: { title: 'Trend' }, defaultTable: 'data',
    data: { data: { rows, ...(typed ? { columns } : {}) } },
    actors: { v: { actor: 'user', label: 'Trend' } },
    encodings: [{ viewId: 'v', chartKind: 'line', channels: ['x','y'], initial: encodings, frame, ...(stacked ? { layers } : {}) }],
  }).createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  const renderer = stacked ? layeredRenderer({ layers: { first: { kind: 'line', dots: 'none' }, second: { kind: 'line', dots: 'ends' } } }) : lineRenderer({ dots: 'ends' });
  const el = document.createElement('div');
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  try {
    await store.refresh();
    const state = store.getState();
    const request = { viewId: 'v', columns: state.columns as ViewFrameRequest['columns'], frame: state.views[0]!.frame! };
    const stack = layers.map(layer => ({ ...layer, encodings, rows }));
    const answer = stacked ? await frameFor(session, { ...request, layers: stack })
      : await viewFrameFor(session, { ...request, chartKind: 'line', table: 'data', encodings });
    handle.update({ rows, encodings, frame: answer, selection: emptySelection('v'), hover: null, theme: {},
      size: { width: 520, height: 300 }, ...(stacked ? { layers: stack } : {}) });
    const drawn = [...el.querySelectorAll('svg.vzf-line')];
    expect(drawn.map(svg => svg.querySelectorAll('.vzf-line-path').length)).toEqual(stacked ? [1,1] : [1]);
    const titles = drawn.map(svg => [...svg.querySelectorAll('.vzf-line-dot title')].map(dot => dot.textContent!.split(' · ')[0]));
    expect(titles).toEqual(stacked ? [[], ['1','11']] : [['1','11']]);
  } finally { handle.unmount(); store.dispose(); }
});
