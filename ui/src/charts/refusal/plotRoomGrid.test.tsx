// @vitest-environment jsdom
/**
 * THE SIZE A REFUSAL NAMES IS THE LEAST SIZE THAT DRAWS, over every kind that has the plot-room refusal.
 * The sentence is measured on the layout that will draw: the view without the refusal's own lines (they go
 * away once the size is met), the least width first, then the least height at that width, and only a side
 * that is actually short is named. A grid of shapes × sizes, each mounted through its renderer as a host
 * mounts it, checks three things wherever a size is refused:
 *
 *   1. the size it names draws (a side it does not name held at the size the host gave);
 *   2. one pixel less in each side it names does not draw, the other side held at its named value;
 *   3. a side it does not name was already enough: the host's own value for it draws at the named size,
 *      and the sentence's "too narrow / too short / too small" names exactly the sides it asks for.
 *
 * The shapes are the reviewer's eleven through their renderers (each with its warning list; a legend and a
 * warning; a band; a key; a frame of two layers, each layer naming the frame's size), and seven of the same
 * charts used directly, where what a list would hold is drawn as notes in the chart's own top margin.
 *
 * Before (4edd525): the scatter plot at 60 × 90 asked for "width ≥ 94 and height ≥ 91" though 94 × 90 draws,
 * the box plot at 60 × 90 asked 91 when 90 draws, and the histogram at 94 × 100 asked 101 when 100 draws (the
 * refusal's own list line had used up the room); the bar chart at 60 × 60 asked a height of 117 though
 * 76 × 116 draws (the height was searched at the old width, 60; at 76, 92 draws).
 *
 * | case                                                              | before (4edd525)                         | after                                       |
 * |-------------------------------------------------------------------|------------------------------------------|---------------------------------------------|
 * | 18 shapes × 7 sizes: the named size                               | sometimes more than least                | draws, no rect mirrored                     |
 * | the same: one less in a named side, the other at its named value  | sometimes drew (the ask was not least)   | refused                                     |
 * | the same: a side not named                                        | named though the host gave enough        | the host's value draws; never named         |
 * | scatter plot 60 × 90                                              | width ≥ 94 and height ≥ 91               | width ≥ 94 only                             |
 * | box plot 60 × 90                                                  | height ≥ 91 asked, 90 draws              | width only                                  |
 * | histogram 94 × 100                                                | height ≥ 101 asked, 100 draws            | width only                                  |
 * | bar chart (one bar) 60 × 60                                       | height ≥ 117 (searched at width 60)      | width ≥ 76 and height ≥ 92; 76 × 91 refused |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { JSX } from 'react';
import { VizBar } from '../VizBar.js';
import { VizBoxPlot } from '../VizBoxPlot.js';
import { VizHistogram } from '../VizHistogram.js';
import { VizLine } from '../VizLine.js';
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
  type RenderLayer,
  type RenderRow,
  type RenderState,
} from '../../contract/index.js';

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanup();
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

interface Size { readonly width: number; readonly height: number }
const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });

function mount(renderer: Renderer, state: Partial<RenderState>, size: Size, layerIds: readonly string[] = []): HTMLElement {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = renderer.mount(el, {
    protocolVersion: RENDERER_PROTOCOL_VERSION,
    viewId: 'v',
    callbacks: callbacks(),
    ...(layerIds.length === 0 ? {} : { layers: Object.fromEntries(layerIds.map((id) => [id, callbacks()])) }),
  });
  cleanups.push(() => mounted.unmount());
  mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, ...state, size });
  return el;
}

const POINTS: readonly RenderRow[] = [{ id: 'p1', x: 1, y: 3 }, { id: 'p2', x: 2, y: 7 }];
const LOG_Y = { y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 10], transform: 'log' } } as never;
const SERIES: readonly RenderRow[] = [
  { d: '2026-05-01', v: 2, s: 'Casual' },
  { d: '2026-05-02', v: 5, s: 'Casual' },
  { d: '2026-05-01', v: 3, s: 'Formal' },
  { d: '2026-05-02', v: 0, s: 'Formal' },
];
const AREAS: readonly RenderRow[] = [{ area: 'TX', value: 3 }, { area: 'CA', value: 5 }, { area: 'NY', value: 4 }];
const CATEGORICAL_X = { x: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['TX', 'CA', 'NY'] } } as never;
const REGIONS: readonly RenderRow[] = [
  { region: 'East', year: '2023', count: 5 },
  { region: 'East', year: '2024', count: 12 },
  { region: 'West', year: '2024', count: 7 },
  { region: 'North', year: '2023', count: 3 },
];
const BINS: readonly RenderRow[] = [{ x0: 0, x1: 10, count: 4 }, { x0: 10, x1: 20, count: 9 }];
const YEAR_BINS: readonly RenderRow[] = [
  { x0: 0, x1: 10, year: '2023', count: 4 },
  { x0: 10, x1: 20, year: '2023', count: 9 },
  { x0: 0, x1: 10, year: '2024', count: 6 },
  { x0: 10, x1: 20, year: '2024', count: 11 },
];
const BOX: readonly RenderRow[] = [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, outliers: [9], count: 3 }];
const CELLS: readonly RenderRow[] = [{ x0: 0, x1: 10, y: 'a', count: 3 }, { x0: 10, x1: 20, y: 'b', count: 1 }];
const TWO_LAYERS: readonly RenderLayer[] = [
  { layerId: 'bars', table: 't', rows: [{ k: 'A', count: 4 }, { k: 'B', count: 9 }], encodings: { category: 'k', y: 'count' } },
  { layerId: 'trend', table: 't', rows: [{ k: 'A', count: 5 }, { k: 'B', count: 7 }], encodings: { x: 'k', y: 'count' } },
];

/** A shape: how a host mounts it at a size, and the parts that each carry a refusal (a frame's layers; a plain view is one part). */
interface Shape { readonly name: string; readonly mount: (size: Size) => HTMLElement; readonly parts: readonly (string | undefined)[] }
const plain = (name: string, renderer: () => Renderer, state: Partial<RenderState>): Shape => ({ name, mount: (size) => mount(renderer(), state, size), parts: [undefined] });

const SHAPES: readonly Shape[] = [
  plain('scatter plot', () => scatterRenderer(), { rows: POINTS, encodings: { x: 'x', y: 'y' } }),
  plain('scatter plot with a warning (a zero on a log y)', () => scatterRenderer(), { rows: [...POINTS, { id: 'p3', x: 3, y: 0 }], encodings: { x: 'x', y: 'y' }, frame: LOG_Y }),
  plain('line chart with a legend and a warning', () => lineRenderer(), { rows: SERIES, encodings: { x: 'd', y: 'v', color: 's' }, frame: LOG_Y }),
  plain('band line', () => lineRenderer(), { rows: AREAS, encodings: { x: 'area', y: 'value' }, frame: CATEGORICAL_X }),
  plain('bar chart', () => barRenderer(), { rows: [{ k: 'A', count: 4 }], encodings: { category: 'k', y: 'count' } }),
  plain('grouped bar chart with its key', () => barRenderer(), { rows: REGIONS, encodings: { category: 'region', y: 'count', group: 'year' } }),
  plain('histogram', () => histogramRenderer(), { rows: BINS, encodings: { x: 'x0', y: 'count' } }),
  plain('grouped histogram', () => histogramRenderer(), { rows: YEAR_BINS, encodings: { x: 'value', group: 'year' } }),
  plain('box plot', () => boxPlotRenderer(), { rows: BOX, encodings: { x: 'category', y: 'median' } }),
  plain('heatmap', () => heatmapRenderer(), { rows: CELLS, encodings: { x: 'x', y: 'y' } }),
  {
    name: 'two-layer frame (bars under a line)',
    mount: (size) => mount(layeredRenderer({ layers: { bars: { kind: 'bar' }, trend: { kind: 'line' } } }), { layers: TWO_LAYERS }, size, ['bars', 'trend']),
    parts: ['bars', 'trend'],
  },
];

/**
 * The same charts used directly, with no warning list: what a list would hold is drawn as notes in the chart's
 * own top margin, so a layout that changes with the width (the crowded-bars note, a slant, a key, a legend) is
 * counted by the chart itself.
 */
const direct = (name: string, draw: (size: Size) => JSX.Element): Shape => ({ name: `${name}, used directly`, mount: (size) => render(draw(size)).container, parts: [undefined] });
const NAMED_BARS = ['Northeast', 'Southwest', 'Midwest', 'Pacific', 'Mountain', 'Atlantic'].map((category, i) => ({ category, count: i + 2 }));
const DIRECT_SHAPES: readonly Shape[] = [
  direct('bar chart of one bar', (size) => <VizBar data={[{ category: 'East', count: 3 }]} {...size} />),
  direct('bar chart of six named bars', (size) => <VizBar data={NAMED_BARS} {...size} />),
  direct('grouped bar chart with its key', (size) => <VizBar data={[{ category: 'East', group: 'a', count: 3 }, { category: 'East', group: 'b', count: 1 }, { category: 'West', group: 'a', count: 2 }]} groupField="g" {...size} />),
  direct('line chart with a legend', (size) => <VizLine data={[{ date: '2026-04-01', value: 1, series: 'Casual' }, { date: '2026-04-02', value: 2, series: 'Casual' }, { date: '2026-04-01', value: 3, series: 'Formal' }, { date: '2026-04-02', value: 1, series: 'Formal' }]} {...size} />),
  direct('band line of six slots', (size) => <VizLine data={NAMED_BARS.map(({ category, count }) => ({ category, value: count }))} {...size} />),
  direct('histogram with two note lines', (size) => <VizHistogram data={[{ x0: 0, x1: 10, count: 4 }, { x0: 10, x1: 20, count: 9 }]} domain={{ x: [5, 15], y: [0, 5] }} {...size} />),
  direct('box plot', (size) => <VizBoxPlot data={BOX as never} {...size} />),
];

const SIZES: readonly Size[] = [
  { width: 1, height: 1 },
  { width: 60, height: 60 },
  { width: 60, height: 90 },
  { width: 94, height: 100 },
  { width: 40, height: 300 },
  { width: 420, height: 40 },
  { width: 160, height: 75 },
];

const within = (el: Element, part: string | undefined): Element | null => (part === undefined ? el : el.querySelector(`[data-layer="${part}"]`));
const refusalOf = (el: Element, part: string | undefined): string | undefined => within(el, part)?.querySelector('.vzf-chart-refusal')?.textContent ?? undefined;
const draws = (el: Element, part: string | undefined): boolean =>
  refusalOf(el, part) === undefined && within(el, part)?.querySelector(part === undefined ? 'svg.vzf-chart' : 'svg') != null;
/** Every rect drawn has a size that is not negative: drawn, not mirrored (a check that does not ask the refusal). */
const unmirrored = (el: Element): boolean => [...el.querySelectorAll('rect')].every((r) => !(Number(r.getAttribute('width') ?? 0) < 0) && !(Number(r.getAttribute('height') ?? 0) < 0));

const SENTENCE = /^this .+ is (\d+) px wide and (\d+) px tall, too (small|narrow|short) to draw its plot readably — give it (.+)\.$/;
interface Asked { readonly said: Size; readonly too: string; readonly width?: number; readonly height?: number }
function asked(text: string): Asked {
  const m = SENTENCE.exec(text);
  if (m === null) throw new Error(`not a plot-room refusal: ${text}`);
  const width = /a width of at least (\d+) px/.exec(m[4]!)?.[1];
  const height = /a height of at least (\d+) px/.exec(m[4]!)?.[1];
  return { said: { width: Number(m[1]), height: Number(m[2]) }, too: m[3]!, ...(width === undefined ? {} : { width: Number(width) }), ...(height === undefined ? {} : { height: Number(height) }) };
}

const GRID = [...SHAPES, ...DIRECT_SHAPES].flatMap((shape) => SIZES.flatMap((size) => shape.parts.map((part) => ({ shape, size, part }))));
const kinds = new Set<string>();

describe('the size a refusal names is the least size that draws, for every kind, at every size of the grid', () => {
  it.each(GRID.map((c) => [`${c.shape.name}${c.part === undefined ? '' : ` · ${c.part}`}`, `${String(c.size.width)} × ${String(c.size.height)}`, c] as const))(
    '%s at %s',
    (_name, _at, { shape, size, part }) => {
      const text = refusalOf(shape.mount(size), part);
      if (text === undefined) return;
      const ask = asked(text);
      kinds.add(ask.too);
      expect(ask.said).toEqual(size);
      expect(ask.width !== undefined || ask.height !== undefined).toBe(true);
      expect(ask.too).toBe(ask.width !== undefined && ask.height !== undefined ? 'small' : ask.width !== undefined ? 'narrow' : 'short');
      const named: Size = { width: ask.width ?? size.width, height: ask.height ?? size.height };

      // 1. the size it names draws
      const atNamed = shape.mount(named);
      expect(draws(atNamed, part), `${shape.name} at the named ${String(named.width)} × ${String(named.height)}`).toBe(true);
      expect(unmirrored(atNamed)).toBe(true);
      // 2. one pixel less in each named side does not draw, the other side at its named value
      if (ask.width !== undefined) {
        expect(ask.width).toBeGreaterThan(size.width);
        expect(draws(shape.mount({ width: ask.width - 1, height: named.height }), part), `${shape.name} one px narrower`).toBe(false);
      }
      if (ask.height !== undefined) {
        expect(ask.height).toBeGreaterThan(size.height);
        expect(draws(shape.mount({ width: named.width, height: ask.height - 1 }), part), `${shape.name} one px shorter`).toBe(false);
      }
      // 3. a side it does not name was already enough: the host's own value for it draws at the named size
      if (ask.width === undefined) expect(draws(shape.mount({ width: size.width, height: named.height }), part)).toBe(true);
      if (ask.height === undefined) expect(draws(shape.mount({ width: named.width, height: size.height }), part)).toBe(true);
    },
  );

  it('the grid refuses for its width alone, its height alone and both', () => {
    expect([...kinds].sort()).toEqual(['narrow', 'short', 'small']);
  });
});

describe('the sizes the reviewer found, as said now', () => {
  const said = (shape: string, size: Size, part?: string): string | undefined => refusalOf(SHAPES.find((s) => s.name === shape)!.mount(size), part);

  it('a scatter plot at 60 × 90 asks for its width only: 94 × 90 draws', () => {
    expect(said('scatter plot', { width: 60, height: 90 })).toBe('this scatter plot is 60 px wide and 90 px tall, too narrow to draw its plot readably — give it a width of at least 94 px.');
  });

  it('a box plot at 60 × 90 asks for no height: 90 draws once the width is met', () => {
    expect(asked(said('box plot', { width: 60, height: 90 })!).height).toBeUndefined();
  });

  it('a histogram at 94 × 100 asks for no height: 100 draws once the width is met', () => {
    expect(asked(said('histogram', { width: 94, height: 100 })!).height).toBeUndefined();
  });

  it('a bar chart at 60 × 60 asks for the height at its least width: 76 × 92 draws, 76 × 91 does not', () => {
    expect(said('bar chart', { width: 60, height: 60 })).toBe('this bar chart is 60 px wide and 60 px tall, too small to draw its plot readably — give it a width of at least 76 px and at that width a height of at least 92 px.');
    expect(said('bar chart', { width: 76, height: 92 })).toBeUndefined();
    expect(said('bar chart', { width: 76, height: 91 })).toBe('this bar chart is 76 px wide and 91 px tall, too short to draw its plot readably — give it a height of at least 92 px at this width.');
  });
});
