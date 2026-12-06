// @vitest-environment jsdom
/**
 * The badge stands inside the PLOT rectangle, in its top-right corner, so it can cover marks but never
 * an axis label: tick labels and axis titles all stand outside that rectangle, and each one is drawn
 * away from it from its anchor point (left labels end at the anchor, right labels start there, bottom
 * labels hang below it).
 *
 * | frame                                           | badge                                     |
 * |-------------------------------------------------|-------------------------------------------|
 * | two layers, two y scales (left and right axis)  | no tick label or axis title anchored in it |
 * | a plain view                                    | the plot rectangle of the view's kind      |
 */
import { afterEach, expect, it, vi } from 'vitest';
import { layeredRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type ResolvedChannel } from '../../contract/types.js';
import { FRAME_PADS, framePlotBox } from '../VizFrame.js';

const dispose: (() => void)[] = [];
afterEach(() => { for (const fn of dispose.splice(0)) fn(); });

const px = (value: string) => Number(value.replace('px', ''));
const callbacks = () => ({ emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() });

function mount(el: HTMLElement) {
  document.body.appendChild(el);
  dispose.push(() => el.remove());
  return el;
}

/** The badge's box in frame pixels: the layer it stands in is the plot rectangle. */
function badgeBox(el: Element) {
  const badge = el.querySelector<HTMLElement>('.vzf-warning-badge')!;
  const left = px(badge.style.left), top = px(badge.style.top);
  return { left, top, right: left + px(badge.style.width), bottom: top + px(badge.style.height) };
}

/** Every axis word, as the point it is anchored at, in frame pixels (a layer's svg is offset by its box). */
function axisWords(el: Element) {
  return [...el.querySelectorAll('[data-axis-orient] text, text.vzf-axis-label, text.vzf-frame-axislabel')].map(text => {
    const layer = text.closest<HTMLElement>('.vzf-frame-layer');
    const dx = layer ? px(layer.style.left) : 0, dy = layer ? px(layer.style.top) : 0;
    return { text: text.textContent, orient: text.closest('[data-axis-orient]')?.getAttribute('data-axis-orient') ?? 'title',
      x: Number(text.getAttribute('x')) + dx, y: Number(text.getAttribute('y')) + dy };
  });
}

it('in a two-axis frame, covers no tick label or axis title, the right axis\'s top tick included', () => {
  const independent = { mode: 'independent', guide: 'per-layer', scale: 'quantitative' } as unknown as ResolvedChannel;
  const x = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 2], bounds: [1, 1.5] } as ResolvedChannel;
  const layers = [
    { layerId: 'a', table: 't', rows: [{ p: 1, v: 50 }, { p: 2, v: 90 }], encodings: { x: 'p', y: 'v' } },
    { layerId: 'b', table: 'u', rows: [{ p: 1, v: 4000 }, { p: 2, v: 10000 }], encodings: { x: 'p', y: 'v' } },
  ];
  const el = mount(document.createElement('div'));
  const handle = layeredRenderer({ layers: { a: { kind: 'point' }, b: { kind: 'line' } }, warningPlacement: 'badge' })
    .mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { a: callbacks(), b: callbacks() } });
  dispose.push(() => handle.unmount());
  handle.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 400, height: 300 }, layers, frame: { x, y: independent } });
  expect(el.querySelector('.vzf-warning-toggle')!.textContent).toBe('2 warnings');
  const box = badgeBox(el);
  const words = axisWords(el);
  const right = words.filter(w => w.orient === 'right');
  expect(right.length).toBeGreaterThan(1);
  // the right axis's TOP tick shares the badge's rows, so only the plot's right edge keeps it uncovered
  const topTick = right.reduce((a, b) => (b.y < a.y ? b : a));
  expect(topTick.y).toBeGreaterThanOrEqual(box.top);
  expect(topTick.y).toBeLessThan(box.top + 24);
  expect(topTick.x).toBeGreaterThan(box.right);
  const inside = words.filter(w => w.x >= box.left && w.x <= box.right && w.y >= box.top && w.y <= box.bottom);
  expect(inside).toEqual([]);
});

it('in a plain view, stands in the plot rectangle of the view\'s kind', () => {
  const el = mount(document.createElement('div'));
  const handle = scatterRenderer({ warningPlacement: 'badge' }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
  dispose.push(() => handle.unmount());
  const y = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 12], bounds: [0, 5] } as ResolvedChannel;
  handle.update({ rows: [{ id: 'a', x: 1, y: 12 }], encodings: { x: 'x', y: 'y' }, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 300, height: 200 }, frame: { y } });
  const plot = framePlotBox(FRAME_PADS.point, 300, 200);
  expect(badgeBox(el)).toEqual(plot);
  expect(axisWords(el).filter(w => w.x >= plot.left && w.x <= plot.right && w.y >= plot.top && w.y <= plot.bottom)).toEqual([]);
});
