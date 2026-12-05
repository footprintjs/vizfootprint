// @vitest-environment jsdom
/**
 * | Case | Today | After |
 * | --- | --- | --- |
 * | No label field, including rows with a name | Titles and brush | Same markup and gesture |
 * | Named text or number on plain or layered points | Title describes coordinates only | Caption and accessible point name |
 * | Coincident points or long names | No captions | Keep all named dots, show only captions that fit |
 * | A linked selection changes | Dots dim | Their labels dim too; bright points get space first |
 * | Missing, empty or unsupported value, unplaceable point | No caption | No invented label |
 */
import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { VizScatter } from '../VizScatter.js';
import { buildDashboard } from 'vizfootprint/def';
import { viewFrameFor, frameFor, type ViewFrameRequest } from '../../adapter/frame.js';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { scatterRenderer, layeredRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION } from '../../contract/types.js';

const rows = [
  { id: 'a', x: 2, y: 2, name: 'North' },
  { id: 'b', x: 5, y: 5, name: 'South' },
];
const encodings = { x: 'x', y: 'y' };
const layers = [{ layerId: 'points', table: 't', chartKind: 'point', channels: ['x', 'y'], initial: encodings }];
const cleanups: (() => void)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0)) cleanup(); });

it.each([false, true])('labels session points with a layered chart and explicit columns set to %s', async stacked => {
  const columns = { x: { type: 'number' }, y: { type: 'number' }, id: { type: 'string' }, name: { type: 'string' } } as const;
  const y = { bounds: [0, 10] as const, ...(stacked ? { mode: 'shared' as const, guide: 'merged' as const } : {}) };
  const dashboard = buildDashboard({
    meta: { title: 'Samples' }, defaultTable: 't', data: { t: { rows, ...(stacked ? { columns } : {}) } },
    actors: { v: { actor: 'user', label: 'Samples' } },
    encodings: [{ viewId: 'v', chartKind: 'scatter', channels: ['x', 'y'], initial: encodings,
      frame: { y }, ...(stacked ? { layers } : {}) }],
  });
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  cleanups.push(() => store.dispose());
  await store.refresh();
  const state = store.getState();
  const request = { viewId: 'v', columns: state.columns as ViewFrameRequest['columns'], frame: state.views[0]!.frame! };
  const stack = layers.map(layer => ({ ...layer, encodings, rows }));
  const frame = stacked ? await frameFor(session, { ...request, layers: stack })
    : await viewFrameFor(session, { ...request, encodings, chartKind: 'scatter', table: 't' });
  const options = { labelField: 'name' };
  const renderer = stacked ? layeredRenderer({ layers: { points: { kind: 'point', ...options } } }) : scatterRenderer(options);
  const el = document.createElement('div');
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  cleanups.push(() => handle.unmount());
  handle.update({ rows, encodings, frame, selection: emptySelection('v'), hover: null,
    theme: {}, size: { width: 520, height: 340 }, ...(stacked ? { layers: stack } : {}) });
  expect([...el.querySelectorAll('.vzf-point-label')].map(label => label.textContent)).toEqual(['North', 'South']);
  expect(el.querySelector('circle[aria-label]')?.getAttribute('aria-label')).toContain('North');
});

it('preserves the original tooltip for a missing value and displays zero as a name', () => {
  const data = [{ id: 'missing', x: 2, y: 3 }, { id: 'zero', x: 5, y: 7, row: { name: 0 } }];
  const el = document.createElement('div');
  el.innerHTML = renderToStaticMarkup(<VizScatter data={data} labelField="name" />);
  expect([...el.querySelectorAll('circle title')].map(e => e.textContent)).toEqual(['missing · x 2 · y 3', '0 · zero · x 5 · y 7']);
  expect(el.querySelectorAll('circle[role=img]')).toHaveLength(1);
  el.innerHTML = renderToStaticMarkup(<VizScatter data={data} />);
  expect(el.querySelector('svg')?.getAttribute('role')).toBe('img');
  expect(el.querySelector('circle[aria-label], .vzf-point-label')).toBeNull();
});

it('keeps the names with the dots on a log scale and after a linked highlight', () => {
  const data = rows.concat({ id: 'excluded', x: 0, y: 2, name: 'Outside' }).map(row => ({ ...row, row }));
  const selection = { ...emptySelection('v'), clauses: new Map([['picker', {
    kind: 'point' as const, field: 'id', value: 'a', response: 'highlight' as const,
    predicate: (row: Readonly<Record<string, unknown>>) => row['id'] === 'a',
  }]]) };
  const el = document.createElement('div');
  el.innerHTML = renderToStaticMarkup(<VizScatter data={data} domain={{ transform: { x: 'log' } }}
    labelField="name" selection={selection} />);
  expect([...el.querySelectorAll('circle title')].map(e => e.textContent)).toEqual(['North · a · x 2 · y 2', 'South · b · x 5 · y 5']);
  expect(el.querySelector('.vzf-point-label.vzf-dim')?.textContent).toBe('South');
  expect(el.querySelector('circle.vzf-dim')?.getAttribute('aria-label')).toContain('South');
});
