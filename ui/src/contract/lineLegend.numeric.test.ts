// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { buildDashboard, layerAddress } from 'vizfootprint/def';
import { frameFor } from '../adapter/frame.js';
import { layerRowsFor } from '../adapter/layerRows.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { layeredRenderer, lineRenderer, type LineRendererOptions } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION } from './types.js';

const encodings = { x: 'x', y: 'y', color: 'region' };
const channels = Object.keys(encodings);
const rows = ['West', 'East', 'North'].flatMap((region, i) =>
  [13, 22, 31].map((x, j) => ({ region, x: i === 2 ? x : String(x), y: i * 3 + j })));
const declarations = ['baseline', 'trend'].map(layerId =>
  ({ layerId, table: 'data', chartKind: 'line', channels, initial: encodings }));
const columns = { x: { type: 'number' }, y: { type: 'number' }, region: { type: 'string' } } as const;
const frame = { x: { mode: 'shared' }, y: { mode: 'shared' } } as const;
const cases: { door: string; legend: LineRendererOptions['legend'] }[] = [
  { door: 'standalone', legend: false }, { door: 'hidden', legend: false },
  { door: 'empty', legend: [] }, { door: 'listed', legend: ['North', 'West'] },
];

it.each(cases)('uses the quantitative x fold for numeric text through the $door renderer', async ({ door, legend }) => {
  const session = buildDashboard({
    meta: { title: 'Trend' }, defaultTable: 'data', data: { data: { rows, columns } },
    actors: { v: { actor: 'user', label: 'Trend' } },
    encodings: [{ viewId: 'v', chartKind: 'line', channels, initial: encodings, layers: declarations, frame }],
  }).createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  const el = document.createElement('div');
  const renderer = door === 'standalone' ? lineRenderer({ legend }) : layeredRenderer({
    layers: { baseline: { kind: 'line', legend }, trend: { kind: 'line', legend } },
  });
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  try {
    await store.refresh();
    const layers = await Promise.all(declarations.map(async decl => {
      const result = await layerRowsFor(session, layerAddress('v', decl.layerId));
      if (!result.ok) throw new Error('Expected the declared layer rows to be available');
      expect(result.rows.map(row => row.x)).toEqual(rows.map(row => row.x));
      return { ...decl, encodings, rows: result.rows };
    }));
    const fold = await frameFor(session, { viewId: 'v', columns: store.getState().columns, frame, layers });
    expect(fold?.x).toMatchObject({ scale: 'quantitative', domain: [13, 31] });
    handle.update({ layers, rows: layers[0]!.rows, encodings, frame: fold, selection: emptySelection('v'),
      theme: {}, hover: null, size: { width: 180, height: 280 } });
    const points = [...el.querySelectorAll('svg.vzf-line')].map(svg => svg.querySelectorAll('.vzf-line-dot').length);
    expect(points).toEqual(door === 'standalone' ? [9] : [9, 9]);
    if (door === 'listed') expect([...el.querySelectorAll('.vzf-frame-keys ul')].map(key =>
      [...key.children].map(li => li.textContent))).toEqual([['West', 'North'], ['West', 'North']]);
  } finally { handle.unmount(); store.dispose(); }
});
