// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { buildDashboard, layerAddress } from 'vizfootprint/def';
import { frameFor } from '../adapter/frame.js';
import { layerRowsFor } from '../adapter/layerRows.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { layeredRenderer, lineRenderer, type LineRendererOptions } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer } from './types.js';

const encodings = { x: 'x', y: 'y', color: 'region' };
const channels = Object.keys(encodings);
const columns = { x: { type: 'number' }, y: { type: 'number' }, region: { type: 'string' } } as const;
const frame = { x: { mode: 'shared' }, y: { mode: 'shared' } } as const;

async function readFrame(singleBaseline = false, nativeNumbers = false) {
  const rows = ['West', 'East', 'North'].flatMap((region, i) =>
    [13, 22, 31].map((x, j) => ({ region, x: nativeNumbers || i === 2 ? x : String(x), y: i * 3 + j })));
  const data = { baseline: { rows: singleBaseline ? rows.filter(r => r.region === 'West') : rows, columns },
    trend: { rows, columns } };
  const declarations = (['baseline', 'trend'] as const).map(layerId =>
    ({ layerId, table: layerId, chartKind: 'line', channels, initial: encodings }));
  const session = buildDashboard({
    meta: { title: 'Trend' }, defaultTable: 'trend', data,
    actors: { v: { actor: 'user', label: 'Trend' } },
    encodings: [{ viewId: 'v', chartKind: 'line', channels, initial: encodings, layers: declarations, frame }],
  }).createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  try {
    await store.refresh();
    const layers = await Promise.all(declarations.map(async decl => {
      const result = await layerRowsFor(session, layerAddress('v', decl.layerId));
      if (!result.ok) throw new Error('Expected the declared layer rows to be available');
      expect(result.rows.map(row => row.x)).toEqual(data[decl.table].rows.map(row => row.x));
      return { ...decl, encodings, rows: result.rows };
    }));
    const fold = await frameFor(session, { viewId: 'v', columns: store.getState().columns, frame, layers });
    expect(fold?.x).toMatchObject({ scale: 'quantitative', domain: [13, 31] });
    return { layers, rows, encodings, frame: fold };
  } finally { store.dispose(); }
}

function observe(renderer: Renderer, state: Awaited<ReturnType<typeof readFrame>>) {
  const el = document.createElement('div');
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  try {
    handle.update({ ...state, selection: emptySelection('v'), theme: {}, hover: null, size: { width: 180, height: 280 } });
    expect(el.querySelector('.vzf-chart-refusal')).toBeNull();
    return {
      points: [...el.querySelectorAll('svg.vzf-line')].map(svg => svg.querySelectorAll('.vzf-line-dot').length),
      keys: [...el.querySelectorAll('.vzf-frame-keys ul')].map(key =>
        [key.getAttribute('aria-label'), [...key.children].map(li => li.textContent)]),
    };
  } finally { handle.unmount(); }
}

type Legend = LineRendererOptions['legend'];
const splitCases: { door: string; legend: Legend }[] = [
  { door: 'standalone', legend: false }, { door: 'hidden', legend: false },
  { door: 'empty', legend: [] }, { door: 'listed', legend: ['North', 'West'] },
];

it.each(splitCases)('uses the quantitative x fold for numeric text through the $door renderer', async ({ door, legend }) => {
  const renderer = door === 'standalone' ? lineRenderer({ legend }) : layeredRenderer({
    layers: { baseline: { kind: 'line', legend }, trend: { kind: 'line', legend } },
  });
  const seen = observe(renderer, await readFrame());
  expect(seen.points).toEqual(door === 'standalone' ? [9] : [9, 9]);
  if (door === 'listed') expect(seen.keys).toEqual([
    ['Series for baseline', ['West', 'North']], ['Series for trend', ['West', 'North']],
  ]);
});

const siblingCases: { mode: string; legend?: Legend; native?: boolean }[] = [
  { mode: 'omitted' }, { mode: 'hidden', legend: false },
  { mode: 'listed', legend: ['West'] }, { mode: 'omitted with native numbers', native: true },
];

it.each(siblingCases)('draws the one-series sibling with its key $mode', async ({ legend, native }) => {
  const renderer = layeredRenderer({ layers: {
    baseline: { kind: 'line', ...(legend === undefined ? {} : { legend }) },
    trend: { kind: 'line', legend: ['North', 'West'] },
  } });
  const seen = observe(renderer, await readFrame(true, native));
  expect(seen.points).toEqual([3, 9]);
  const trendKey = ['Series for trend', ['West', 'North']];
  expect(seen.keys).toEqual(legend ? [['Series for baseline', ['West']], trendKey] : [trendKey]);
});
