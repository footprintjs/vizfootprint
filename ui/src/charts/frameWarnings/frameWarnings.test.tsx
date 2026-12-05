// @vitest-environment jsdom
/**
 * Case | Before | After
 * Same warning from two layers | two overprinted texts | one entry naming both layers
 * Different counts or bounds | text overlaps | distinct sentences and layer IDs
 * A layer changes, moves or disappears | independent chart ink | current contributors in declaration order
 * All points fit | quiet charts | no list or reserved space
 * Narrow category slots | warning in each mark | measured crowding warning in the frame
 * Standalone, or static output before mounting | chart warnings | warnings still readable
 */
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { frameFor, type ViewFrameRequest } from '../../adapter/frame.js';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { layeredRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION } from '../../contract/types.js';

const encodings = { x: 'x', y: 'y' };
const rows = [{ id: 'one', x: 1, y: 2 }, { id: 'two', x: 2, y: 12 }];
const ids = ['near', 'far'];
const layers = ids.map(layerId => ({ layerId, table: 'data', chartKind: 'point', channels: ['x','y'], initial: encodings }));
const dispose: (() => void)[] = [];
afterEach(() => { for (const fn of dispose.splice(0)) fn(); });

async function mount(typed: boolean) {
  const dashboard = buildDashboard({
    meta: { title: 'Samples' }, defaultTable: 'data',
    data: { data: { rows, ...(typed ? { columns: { x: { type: 'number' as const }, y: { type: 'number' as const } } } : {}) } },
    actors: { v: { actor: 'user', label: 'Samples' } },
    encodings: [{ viewId: 'v', chartKind: 'scatter', channels: ['x','y'], layers,
      frame: { y: { mode: 'shared', bounds: [0, 10] } } }],
  });
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  dispose.push(() => store.dispose());
  await store.refresh();
  const state = store.getState();
  const stack = layers.map(layer => ({ ...layer, encodings, rows }));
  const frame = await frameFor(session, { viewId:'v', columns: state.columns as ViewFrameRequest['columns'], frame: state.views[0]!.frame!, layers: stack });
  const renderer = layeredRenderer({ layers: { near: {kind:'point'}, far: {kind:'point'} } });
  const el = document.createElement('div');
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  dispose.push(() => handle.unmount());
  const update = (layersToDraw = stack) => handle.update({ rows, encodings, frame, layers: layersToDraw,
    selection: emptySelection('v'), hover:null, theme:{}, size:{width:340,height:240} });
  update();
  return { el, stack, update };
}

const messages = (el: HTMLElement) => [...el.querySelectorAll('.vzf-frame-warnings li')].map(n => n.textContent);
it.each([false, true])('shows one frame warning for the two contributing layers (typed columns %s)', async typed => {
  const { el } = await mount(typed);
  expect(el.querySelectorAll('[role="group"][data-vzf="frame"] ul[aria-label="Chart warnings"]')).toHaveLength(1);
  expect(messages(el)).toHaveLength(1);
  expect(messages(el)[0]).toMatch(/near, far.*y has 1 value outside its declared bounds \[0, 10\]/);
  expect(el.querySelector('.vzf-frame-layer .vzf-outside-note')).toBeNull();
  expect([...el.querySelectorAll('.vzf-scatter')].every(svg => !svg.getAttribute('aria-label')?.includes('outside'))).toBe(true);
  expect(el.querySelectorAll('.vzf-dot')).toHaveLength(4);
});

it('keeps different counts separate and drops obsolete notes on subsequent pushes', async () => {
  const { el, update, stack } = await mount(true);
  const different = { ...stack[1]!, rows: [...rows, { id: 'three', x: 1.5, y: 18 }] };
  update([different, stack[0]!]);
  expect(messages(el)).toEqual([expect.stringMatching(/far.*y has 2 values/), expect.stringMatching(/near.*y has 1 value/)]);
  update([stack[1]!]);
  expect(messages(el)).toEqual([expect.stringMatching(/far.*y has 1 value/)]);
  update([{ ...stack[1]!, rows: rows.slice(0, 1) }]);
  expect(el.querySelector('.vzf-frame-warnings')).toBeNull();
});
