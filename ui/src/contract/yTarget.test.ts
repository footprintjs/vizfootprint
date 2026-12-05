// @vitest-environment jsdom
/**
 * | Case | Today | After |
 * | --- | --- | --- |
 * | Linear rule and band on a numeric y | Raw numbers in the accessible name only | A visible label and matching accessible value use the owning axis’s units and distinguish off-tick values |
 * | Automatic extent with an outside numeric reference | Data extent stays fixed | Include the rule or eligible band endpoints and move all marks on the shared scale |
 * | Explicit bounds | Outside or clipped status is available only to assistive technology | Preserve the bound and label the outside, partial or touching reference visibly |
 * | Independent y | Target belongs to the named layer | Draw once, format on its owner and extend only its owner's automatic scale |
 * | Count and log axes | An outside reference is not painted | Keep zero-anchored counts and positive log domains; report unplaceable values visibly |
 * | No reference, unbound plain y, invalid ownership | Ordinary chart or existing refusal | Preserve those same marks, interactions and words |
 */
import { afterEach, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import { frameFor, viewFrameFor, type ViewFrameRequest } from '../adapter/frame.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { layeredRenderer, scatterRenderer } from './renderers.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION } from './types.js';

const rows = [{ x: 1, low: 0, high: 100 }, { x: 2, low: 5, high: 150 }, { x: 3, low: 10, high: 200 }];
const layers = ['low', 'high'].map(layerId => ({
  layerId, table: 't', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'x', y: layerId },
}));
const cleanups: (() => void)[] = [];
afterEach(() => { for (const close of cleanups.splice(0)) close(); });

async function draw(y: Record<string, unknown>, typed = false, stacked = false, pushedOwner?: string) {
  const encodings = { x: 'x', y: 'low' };
  const dashboard = buildDashboard({
    meta: { title: 'Targets' }, data: { t: { rows, ...(typed ? { columns: { low: { type: 'number' }, high: { type: 'number' }, x: { type: 'number' } } } : {}) } },
    actors: { v: { actor: 'user', label: 'Measurements' } }, defaultTable: 't',
    encodings: [{ viewId: 'v', chartKind: 'scatter', channels: ['x', 'y'], initial: encodings,
      ...(stacked ? { layers } : {}), frame: { y } }],
  } as never);
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const view = store.getState().views.find(v => v.viewId === 'v')!;
  const request = { viewId: 'v', columns: store.getState().columns as ViewFrameRequest['columns'], frame: view.frame! };
  const stack = layers.map(l => ({ ...l, encodings: l.initial }));
  const frame = stacked ? await frameFor(session, { ...request, layers: stack })
    : await viewFrameFor(session, { ...request, encodings, chartKind: 'scatter', table: 't' });
  const renderer = stacked ? layeredRenderer({ layers: { low: { kind: 'point' }, high: { kind: 'point' } } }) : scatterRenderer();
  const el = document.createElement('div');
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() } });
  const displayed = pushedOwner === undefined ? frame : { ...frame, y: { ...frame.y!, target: { ...line, layerId: pushedOwner } } };
  handle.update({ encodings, frame: displayed, rows, theme: {}, size: { width: 500, height: 300 }, hover: null,
    selection: emptySelection('v'), ...(stacked ? { layers: stack.map(l => ({ ...l, rows })) } : {}) });
  cleanups.push(() => handle.unmount());
  return el;
}

const line = { value: 5, label: 'Service goal' };
const positions = (el: Element) => Array.from(el.querySelectorAll('.vzf-dot'), dot => dot.getAttribute('cy'));
const label = (el: Element) => el.querySelector('svg[aria-label]')!.getAttribute('aria-label')!;
const targetY = (el: Element) => Number(el.querySelector('.vzf-y-target')!.getAttribute('y')) + Number(el.querySelector('.vzf-y-target line')!.getAttribute('y1'));

it.each([false, true])('places a named threshold through the middle point with typed columns %s', async typed => {
  const el = await draw({ target: line }, typed);
  expect(targetY(el)).toBe(Number(positions(el)[1]));
  expect(label(el)).toContain('Service goal: 5');
  expect(el.querySelector('.vzf-y-target')!.getAttribute('pointer-events')).toBe('none');
  expect(positions(el)).toEqual(positions(await draw({ transform: 'linear' }, typed)));
});

it('places one shared target and binds an independent target to the named right layer', async () => {
  const shared = await draw({ mode: 'shared', target: line }, false, true);
  expect(shared.querySelectorAll('.vzf-y-target')).toHaveLength(1);
  const el = await draw({ mode: 'independent', target: { ...line, layerId: 'high', value: 150 } }, true, true);
  const right = el.querySelector('[data-layer="high"]')!;
  expect(el.querySelector('[data-layer="low"] .vzf-y-target')).toBeNull();
  expect(targetY(right)).toBe(Number(positions(right)[1]));
  expect(label(right)).toContain('Service goal: 150');
  expect((right.querySelector('.vzf-y-target line') as SVGElement).style.pointerEvents).toBe('none');
});
it('clips the band against the visible domain and keeps the full range in its name', async () => {
  const el = await draw({ bounds: [0, 10], target: { range: [-5, 5], label: 'Operating range' } });
  const band = el.querySelector('.vzf-y-target rect')!;
  expect(Number(band.getAttribute('height'))).toBe(Number(positions(el)[0]) - Number(positions(el)[1]));
  expect(label(el)).toContain('Operating range: -5 to 5');
  expect(label(el)).toContain('partially visible');
});
it('reports an off-scale target without painting an edge rule', async () => {
  const el = await draw({ bounds: [0, 10], target: { ...line, value: 11 } });
  expect(el.querySelector('.vzf-y-target')).toBeNull();
  expect(label(el)).toContain('outside the y axis');
});
it('refuses an unnamed independent scale or a layer outside this frame', async () => {
  await expect(draw({ mode: 'independent', target: line }, true, true)).rejects.toThrow('name the independent y scale with layerId');
  await expect(draw({ mode: 'independent', target: { ...line, layerId: 'third' } }, true, true)).rejects.toThrow(/third/);
});

it.each([
  [null, 'target object'],
  [{ value: Infinity, label: 'Goal' }, 'finite'],
  [{ value: 4, label: ' ' }, 'label'],
  [{ range: [4, 2], label: 'Goal' }, 'increasing'],
  [{ range: [2, 2], label: 'Goal' }, 'increasing'],
  [{ range: [2, Infinity], label: 'Goal' }, 'finite'],
  [{ range: [1, 2], ...line }, 'either'],
  [{ label: 'Goal' }, 'either'],
  [{ ...line, other: true }, 'unknown target key'],
  [{ ...line, layerId: 5 }, 'nonempty string'],
  [{ ...line, layerId: 'low' }, 'omit layerId'],
])('refuses the invalid target %j', async (target, reason) => {
  await expect(draw({ target })).rejects.toThrow(String(reason));
});

it('keeps zero at the plot edge, and leaves the ordinary chart free of annotations', async () => {
  const base = await draw({ transform: 'linear' });
  expect(base.querySelector('.vzf-y-target')).toBeNull();
  expect(label(base)).not.toContain('Service goal');
  const edge = await draw({ target: { ...line, value: 0 } });
  expect(targetY(edge)).toBe(Number(positions(base)[0]));
  const high = await draw({ target: { ...line, value: 10 } });
  expect(targetY(high)).toBe(Number(positions(base)[2]));
});

it('projects a logarithmic threshold with the same scale as its point', async () => {
  const el = await draw({ transform: 'log', bounds: [1, 100], target: line });
  expect(positions(el)).toHaveLength(2);
  expect(targetY(el)).toBeCloseTo(Number(positions(el)[0]), 8);
});

it.each([
  [{ range: [5, 25], label: 'Upper' }, 'partially visible', true],
  [{ range: [3, 5], label: 'Inner' }, 'Inner: 3 to 5', true],
  [{ range: [10, 12], label: 'Touch' }, 'touches the edge', false],
  [{ range: [-9, -4], label: 'Below' }, 'outside the y axis', false],
])('clips the range %j in data units', async (target, words, visible) => {
  const el = await draw({ bounds: [0, 10], target });
  expect(label(el)).toContain(words);
  expect(!!el.querySelector('.vzf-y-target rect')).toBe(visible);
});

it('clips a band crossing zero before projecting it on a logarithmic y axis', async () => {
  const el = await draw({ transform: 'log', bounds: [1, 100], target: { range: [-1, 10], label: 'Low' } });
  const svg = el.querySelector('.vzf-y-target')!;
  const rect = svg.querySelector('rect')!;
  expect(Number(rect.getAttribute('y'))).toBeCloseTo(Number(svg.getAttribute('height')) / 2);
  expect(Number(rect.getAttribute('height'))).toBeCloseTo(Number(svg.getAttribute('height')) / 2);
  expect(label(el)).toContain('Low: -1 to 10 (partially visible)');
});

it.each([false, true])('checks an externally supplied owner against the shared definition on declared columns %s', async typed => {
  const shared = { mode: 'shared', guide: 'per-layer', target: line };
  const refusal = 'omit layerId for a shared y scale';
  await expect(draw({ ...shared, target: { ...line, layerId: 'high' } }, typed, true)).rejects.toThrow(refusal);
  const pushed = await draw(shared, typed, true, 'high');
  expect(pushed.querySelector('[role="status"]')?.textContent).toContain(refusal);
  expect(pushed.querySelector('.vzf-y-target')).toBeNull();
  const corrected = await draw(shared, typed, true);
  expect(corrected.querySelectorAll('.vzf-y-target')).toHaveLength(1);
  expect(corrected.querySelector('[data-layer="high"] .vzf-y-target')).not.toBeNull();
});

it.each([false, true])('shows and includes a valid automatic target on declared columns %s', async typed => {
  const el = await draw({ target: { label: 'Budget', value: 20 } }, typed);
  expect(el.querySelector('.vzf-y-target-label')?.textContent).toContain('Budget: 20');
  expect(el.querySelector('.vzf-y-target line')).not.toBeNull();
  expect(Number(positions(el)[2])).toBeGreaterThan(targetY(el));
});

it('shows an outside bounded target visibly without moving the points', async () => {
  const reference = await draw({ bounds: [0, 10], target: { label: 'Budget', value: 20 } });
  expect(reference.querySelector('.vzf-y-target-label')?.textContent).toContain('Budget: 20 (outside the y axis)');
  expect(reference.querySelector('.vzf-y-target line')).toBeNull();
  expect(positions(reference)).toEqual(positions(await draw({ bounds: [0, 10] })));
});

it('extends only the named independent scale and retains its sibling’s ticks and points', async () => {
  const base = await draw({ mode: 'independent' }, true, true);
  const el = await draw({ mode: 'independent', target: { label: 'Goal', value: 400, layerId: 'high' } }, true, true);
  const low = (plot: Element) => plot.querySelector('[data-layer="low"]')!;
  const high = (plot: Element) => plot.querySelector('[data-layer="high"]')!;
  expect(positions(low(el))).toEqual(positions(low(base)));
  expect(low(el).querySelector('[data-axis-orient="left"]')!.textContent).toEqual(low(base).querySelector('[data-axis-orient="left"]')!.textContent);
  expect(positions(high(el))).not.toEqual(positions(high(base)));
  expect(targetY(high(el))).toBeLessThan(Number(positions(high(el))[2]));
  expect(high(el).querySelector('.vzf-y-target-label')?.textContent).toBe('Goal: 400 on layer high');
  expect(low(el).querySelector('.vzf-y-target-label')).toBeNull();
});
