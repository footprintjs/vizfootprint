// @vitest-environment jsdom
/**
 * A renderer stays inside the size its host gave it: dashboards are grids, and a view that grew taller
 * when a warning came would shift the page. A plain view's list takes its room from the CHART (drawn
 * `height − the list's height` tall), never from the page; a frame's box has been the given size since
 * 4.3.0. jsdom lays nothing out, so the list's height is given here (48px) where a browser measures it.
 *
 * | view                                       | outer box                       | chart                         |
 * |--------------------------------------------|---------------------------------|-------------------------------|
 * | scatter, line, bar, histogram, box plot: list | list 48 + chart = given height, given width | drawn 48px shorter |
 * | the same, badge                            | the chart alone, given size     | full size (a badge takes no room) |
 * | the same, no warning                       | the chart alone, given size     | full size                     |
 * | layered frame, list                        | the frame's box, given size     | (frames keep their own law)   |
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { barRenderer, boxPlotRenderer, histogramRenderer, layeredRenderer, lineRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type RenderRow, type ResolvedChannel } from '../../contract/types.js';
import type { WarningPlacement } from './WarningNotes.js';

const W = 300, H = 240, LIST = 48;
const dispose: (() => void)[] = [];
beforeEach(() => {
  const real = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('vzf-view-warnings') ? ({ height: LIST, width: W } as DOMRect) : real.call(this);
  });
});
afterEach(() => { for (const fn of dispose.splice(0)) fn(); vi.restoreAllMocks(); });

const y = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 12], bounds: [0, 5] } as ResolvedChannel;
const callbacks = () => ({ emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() });

function mount(renderer: Renderer, rows: readonly RenderRow[], encodings: Record<string, string>, extra: object = { frame: { y } }) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: callbacks(), layers: { dots: callbacks() } });
  dispose.push(() => { handle.unmount(); el.remove(); });
  handle.update({ rows, encodings, selection: emptySelection('v'), hover: null, theme: {}, size: { width: W, height: H }, ...extra });
  return el;
}

/** The chart's drawn size: its viewBox, which the stylesheet scales to the view's width. */
function drawn(el: Element): [number, number] {
  const [, , w, h] = el.querySelector('svg.vzf-chart')!.getAttribute('viewBox')!.split(' ').map(Number);
  return [w!, h!];
}

const KINDS: { kind: string; make: (o?: { warningPlacement: WarningPlacement }) => Renderer; rows: readonly RenderRow[]; quiet: readonly RenderRow[]; encodings: Record<string, string> }[] = [
  { kind: 'scatter', make: scatterRenderer, rows: [{ id: 'a', x: 1, y: 12 }], quiet: [{ id: 'a', x: 1, y: 2 }], encodings: { x: 'x', y: 'y' } },
  { kind: 'line', make: lineRenderer, rows: [{ x: 1, y: 12 }, { x: 2, y: 1 }], quiet: [{ x: 1, y: 2 }, { x: 2, y: 1 }], encodings: { x: 'x', y: 'y' } },
  { kind: 'bar', make: barRenderer, rows: [{ category: 'A', count: 12 }], quiet: [{ category: 'A', count: 2 }], encodings: { category: 'category', y: 'count' } },
  { kind: 'histogram', make: histogramRenderer, rows: [{ x0: 0, x1: 1, count: 12 }], quiet: [{ x0: 0, x1: 1, count: 2 }], encodings: { x: 'v', y: 'count' } },
  { kind: 'box plot', make: boxPlotRenderer, rows: [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 12, outliers: [], count: 4 }],
    quiet: [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 4.5, outliers: [], count: 4 }], encodings: { x: 'category', y: 'y' } },
];

it.each(KINDS)('a $kind with a warning list keeps the given box: the chart is drawn shorter by the list', ({ make, rows, encodings }) => {
  const el = mount(make(), rows, encodings);
  const list = el.querySelector<HTMLElement>('.vzf-view-warnings')!;
  expect(list.querySelectorAll('li')).toHaveLength(1);
  expect(list.style.width).toBe(`${String(W)}px`);
  expect(drawn(el)).toEqual([W, H - LIST]);
  expect(LIST + drawn(el)[1]).toBe(H);
});

it.each(KINDS)('a $kind with a badge, or with no warning, draws its chart at the given size', ({ make, rows, quiet, encodings }) => {
  expect(drawn(mount(make({ warningPlacement: 'badge' }), rows, encodings))).toEqual([W, H]);
  const plain = mount(make(), quiet, encodings);
  expect(plain.querySelector('.vzf-view-warnings')).toBeNull();
  expect(drawn(plain)).toEqual([W, H]);
});

it('a layered frame with a warning list keeps its box at the given size', () => {
  const rows = [{ id: 'a', x: 1, y: 12 }];
  const el = mount(layeredRenderer({ layers: { dots: { kind: 'point' } } }), rows, { x: 'x', y: 'y' },
    { layers: [{ layerId: 'dots', table: 't', rows, encodings: { x: 'x', y: 'y' } }], frame: { y } });
  expect(el.querySelectorAll('ul.vzf-frame-warnings li')).toHaveLength(1);
  const box = el.querySelector<HTMLElement>('[data-vzf="frame"]')!;
  expect([box.style.width, box.style.height]).toEqual([`${String(W)}px`, `${String(H)}px`]);
});
