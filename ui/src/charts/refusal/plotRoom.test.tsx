// @vitest-environment jsdom
/**
 * IS THERE ROOM TO DRAW A PLOT: every chart with a plot box asks one owner (`plotRoom.ts`) before it
 * draws, and a height that leaves its plot less than one pixel is refused in words naming the height
 * that draws. Before, the chart drew anyway: at the edge minus one its full-height columns, brush and
 * plot were 0 px tall, and below that every plot-high rect had a NEGATIVE height (the browser logs
 * `<rect> attribute height: A negative value is not valid`). The edges below are each chart's own
 * margins plus one pixel: histogram 20 + 48, a grouped histogram 320 wide adds its key (18), bar
 * 20 + 48, a grouped bar adds its key and the gap under it (28), scatter and line 18 + 44, box plot
 * 16 + 48, heatmap 16 + 64.
 *
 * | case                                                                  | before                                                   | after                                                                 |
 * |-----------------------------------------------------------------------|----------------------------------------------------------|-----------------------------------------------------------------------|
 * | each chart used directly, at its edge height (plot 1 px)              | drawn                                                    | drawn, the same markup (no rect below zero)                           |
 * | each chart, one pixel under its edge (plot 0 px)                      | drawn: zero-height columns, brush and plot               | refused: `this histogram is 68 px tall, … at least 69 px.`           |
 * | each chart at 1 px                                                    | drawn with negative-height rects                         | refused; the height it names draws                                    |
 * | a chart drawing two note lines itself (top margin grows by 11)        | drawn, negative under 80 px                              | the edge grows with the notes: 80 px                                  |
 * | a plain view through its renderer, too short                          | negative marks under its warning list                    | the sentence in its place and in its warning list                     |
 * | a plain view with a warning, too short once the list takes its room   | negative marks under the list                            | refused, the warning kept beside the refusal, settled in one render   |
 * | a frame layer whose frame is too short                                | negative marks in the layer                              | that layer refused in its place and in the frame's warning list       |
 * | a fractional or not-a-number height                                   | drawn                                                    | said rounded down / as given; the height named is rounded up          |
 * | any chart given room                                                  | drawn                                                    | byte-identical (the 71 fingerprints in contract/layers/markup.test)   |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizHistogram } from '../VizHistogram.js';
import { VizBar } from '../VizBar.js';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { VizBoxPlot } from '../VizBoxPlot.js';
import { VizHeatmap } from '../VizHeatmap.js';
import { MIN_PLOT_HEIGHT, plotRoomRefusal } from './plotRoom.js';
import {
  barRenderer,
  boxPlotRenderer,
  emptySelection,
  heatmapRenderer,
  histogramRenderer,
  layeredRenderer,
  lineRenderer,
  RENDERER_PROTOCOL_VERSION,
  scatterRenderer,
  type Renderer,
  type RendererCallbacks,
  type RenderRow,
  type RenderState,
} from '../../contract/index.js';

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanup();
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

const BINS = [{ x0: 0, x1: 10, count: 4 }, { x0: 10, x1: 20, count: 9 }];
const GROUPED_BINS = [{ x0: 0, x1: 10, group: 'a', count: 4 }, { x0: 0, x1: 10, group: 'b', count: 2 }, { x0: 10, x1: 20, group: 'a', count: 9 }];
const BOX = [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, outliers: [9], count: 3 }];

/** A chart used directly: its name in the sentence, how it is drawn at a height, and the least height that draws. */
type Direct = readonly [chart: string, noun: string, draw: (height: number) => JSX.Element, edge: number];
const DIRECT: readonly Direct[] = [
  ['histogram', 'histogram', (h) => <VizHistogram data={BINS} height={h} />, 69],
  ['grouped histogram, 320 wide', 'histogram', (h) => <VizHistogram data={GROUPED_BINS} groupField="g" width={320} height={h} />, 87],
  ['bar', 'bar chart', (h) => <VizBar data={[{ category: 'East', count: 3 }]} height={h} />, 69],
  ['grouped bar', 'bar chart', (h) => <VizBar data={[{ category: 'East', group: 'a', count: 3 }, { category: 'East', group: 'b', count: 1 }]} groupField="g" height={h} />, 97],
  ['scatter', 'scatter plot', (h) => <VizScatter data={[{ id: 'a', x: 1, y: 1 }, { id: 'b', x: 2, y: 3 }]} height={h} />, 63],
  ['line', 'line chart', (h) => <VizLine data={[{ date: '2026-04-01', value: 1 }, { date: '2026-04-02', value: 2 }]} height={h} />, 63],
  ['box plot', 'box plot', (h) => <VizBoxPlot data={BOX} height={h} />, 65],
  ['heatmap', 'heatmap', (h) => <VizHeatmap data={[{ x0: 0, x1: 10, y: 'a', count: 3 }]} height={h} />, 81],
  // two note lines drawn by the chart itself (a bin outside the given x span, a bin over the given ceiling): the top margin grows by one line
  ['histogram with two note lines', 'histogram', (h) => <VizHistogram data={BINS} domain={{ x: [5, 15], y: [0, 5] }} height={h} />, 80],
];

const refusal = (root: ParentNode): string | undefined => root.querySelector('.vzf-chart-refusal')?.textContent ?? undefined;
const sentence = (noun: string, height: number, edge: number): string =>
  `this ${noun} is ${String(height)} px tall, which leaves its plot no room inside its margins — give it a height of at least ${String(edge)} px.`;
const rectHeights = (root: ParentNode): number[] => [...root.querySelectorAll('rect[height]')].map((r) => Number(r.getAttribute('height')));

describe('a chart used directly', () => {
  it.each(DIRECT)('%s draws at its edge height, with no rect below zero', (_name, _noun, draw, edge) => {
    const { container } = render(draw(edge));
    expect(refusal(container)).toBeUndefined();
    expect(container.querySelector('svg.vzf-chart')).not.toBeNull();
    expect(rectHeights(container).every((h) => h >= 0)).toBe(true);
  });

  it.each(DIRECT)('%s one pixel under its edge is refused in words naming the edge, drawing nothing', (_name, noun, draw, edge) => {
    const { container } = render(draw(edge - 1));
    expect(container.querySelector('svg.vzf-chart')).toBeNull();
    expect(refusal(container)).toBe(sentence(noun, edge - 1, edge));
  });

  it.each(DIRECT)('%s at 1 px is refused, and the height its sentence names draws', (_name, _noun, draw) => {
    const first = render(draw(1));
    const named = Number(/at least (\d+) px/.exec(refusal(first.container)!)![1]);
    first.unmount();
    const { container } = render(draw(named));
    expect(container.querySelector('svg.vzf-chart')).not.toBeNull();
  });
});

// ── through the renderers, with untyped rows as a host sends them ────────────────────────────────

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });

function mount(renderer: Renderer, state: Partial<RenderState>, layerIds: readonly string[] = []): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = renderer.mount(el, {
    protocolVersion: RENDERER_PROTOCOL_VERSION,
    viewId: 'v',
    callbacks: callbacks(),
    ...(layerIds.length === 0 ? {} : { layers: Object.fromEntries(layerIds.map((id) => [id, callbacks()])) }),
  });
  cleanups.push(() => mounted.unmount());
  mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 420, height: 40 }, ...state });
  return el;
}

const listed = (el: Element): string[] => [...el.querySelectorAll('ul.vzf-frame-warnings li')].map((li) => li.textContent ?? '');
const POINTS: readonly RenderRow[] = [{ id: 'p1', x: 1, y: 3 }, { id: 'p2', x: 2, y: 7 }];

/** A plain view: its renderer, what it is sent, its noun, and whether it has a warning list (the heatmap has none). */
type Plain = readonly [kind: string, renderer: () => Renderer, state: Partial<RenderState>, noun: string, listed: boolean];
const PLAIN: readonly Plain[] = [
  ['scatter', () => scatterRenderer(), { rows: POINTS, encodings: { x: 'x', y: 'y' } }, 'scatter plot', true],
  ['line', () => lineRenderer(), { rows: POINTS, encodings: { x: 'x', y: 'y' } }, 'line chart', true],
  ['bar', () => barRenderer(), { rows: [{ k: 'A', count: 4 }], encodings: { category: 'k', y: 'count' } }, 'bar chart', true],
  ['histogram', () => histogramRenderer(), { rows: BINS, encodings: { x: 'x0', y: 'count' } }, 'histogram', true],
  ['box plot', () => boxPlotRenderer(), { rows: BOX, encodings: { x: 'category', y: 'median' } }, 'box plot', true],
  ['heatmap', () => heatmapRenderer(), { rows: [{ x0: 0, x1: 10, y: 'a', count: 3 }], encodings: { x: 'x', y: 'y' } }, 'heatmap', false],
];

describe('a plain view through its renderer', () => {
  it.each(PLAIN)('a %s too short is refused in its place, and in its warning list where it has one', (_kind, renderer, state, noun, hasList) => {
    const el = mount(renderer(), state);
    expect(el.querySelector('svg.vzf-chart')).toBeNull();
    const said = refusal(el)!;
    expect(said.startsWith(`this ${noun} is `)).toBe(true);
    expect(listed(el).some((text) => text.endsWith(said))).toBe(hasList);
  });

  it('keeps the warning it had beside the refusal, and settles in one render once the list takes its room', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    // a zero on a logarithmic y: a warning, so the list takes room and the chart is drawn shorter than the view
    const el = mount(scatterRenderer(), {
      rows: [...POINTS, { id: 'p3', x: 3, y: 0 }],
      encodings: { x: 'x', y: 'y' },
      frame: { y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 10], transform: 'log' } as never },
      size: { width: 420, height: 80 },
    });
    const said = refusal(el)!;
    expect(said.startsWith('this scatter plot is ')).toBe(true);
    expect(listed(el)).toHaveLength(2);
    expect(listed(el).some((text) => text.includes('no place for zero'))).toBe(true);
    expect(listed(el).some((text) => text.endsWith(said))).toBe(true);
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('a frame too short refuses its layer in the layer\'s place and in the frame\'s warning list', () => {
    const el = mount(layeredRenderer({ layers: { h: { kind: 'histogram' } } }), { layers: [{ layerId: 'h', table: 't', rows: BINS, encodings: { x: 'x0', y: 'count' } }], size: { width: 420, height: 60 } }, ['h']);
    const said = el.querySelector('.vzf-frame-layer .vzf-chart-refusal')!.textContent!;
    expect(said).toBe(sentence('histogram', 68, 69));
    expect(listed(el).some((text) => text.endsWith(said))).toBe(true);
  });
});

describe('plotRoomRefusal, the words', () => {
  it('says nothing while the plot has its least height', () => {
    expect(plotRoomRefusal('histogram', 68 + MIN_PLOT_HEIGHT, 68)).toBeUndefined();
  });

  it('says a fractional height rounded down, and names a height rounded up', () => {
    expect(plotRoomRefusal('histogram', 67.58, 68.4)).toBe(sentence('histogram', 67.5, 70));
  });

  it('names a height that is not a number as it was given', () => {
    expect(plotRoomRefusal('heatmap', Number.NaN, 80)).toBe('this heatmap has a height of NaN, which leaves its plot no room inside its margins — give it a height of at least 81 px.');
  });
});
