// @vitest-environment jsdom
/**
 * IS THERE ROOM TO DRAW A PLOT READABLY: every chart with a plot box asks one owner (`plotRoom.ts`) before
 * it draws, along BOTH axes, and a size that leaves either axis too little is refused in words naming what
 * is missing (the width, the height or both) and the size that draws. An axis has room when its plot is at
 * least `MIN_PLOT_LENGTH` (24 px: two lines of tick text and their gap) long AND the labels the chart draws
 * along it keep the gap the axes keep between labels, asked of the chart's own tick rule on a plot that long.
 *
 * Before: only the height was asked, and only for one pixel of plot. At width 20 a histogram mirrored its
 * bins outside the drawing, a bar chart drew 0 px bars and a scatter plot ran its x backwards; at the old
 * 1 px edge a scatter plot drew its y labels 0.9 px apart and a box plot 0.65 px apart. The floors below are
 * each chart's own margins plus the length its labels need (found by the owner's search, pinned here so a
 * change to a margin or a tick rule is seen): each is drawn at its floor with every label clear of the next,
 * and refused one pixel under it.
 *
 * | case                                                                 | before                                              | after                                                                                |
 * |----------------------------------------------------------------------|-----------------------------------------------------|--------------------------------------------------------------------------------------|
 * | each chart at its height floor (width 320)                           | drawn                                               | drawn, every tick label clear of the next                                            |
 * | each chart one pixel under its height floor                          | drawn, y labels on each other (or a 0 px plot)      | refused: `… too short … — give it a height of at least N px at this width.`                        |
 * | each chart at its width floor (height 320)                           | drawn                                               | drawn, every tick label clear of the next                                            |
 * | each chart one pixel under its width floor                           | drawn: mirrored bins, 0 px bars, a reversed x       | refused: `… too narrow … — give it a width of at least N px.`                        |
 * | each chart at 1 × 1 px                                               | drawn with negative-height rects                    | refused naming both; the size it names draws                                         |
 * | a chart drawing two note lines itself (top margin grows by 11)       | drawn                                               | the height floor grows with the notes                                                |
 * | a plain view through its renderer, too short / too narrow            | negative or mirrored marks under its warning list   | the sentence in its place and in its warning list                                    |
 * | a plain view with a warning list, 94 × 86 (the chart's own floor)    | (first push: names 86 px, refused again at 86)      | names 111 px, the view height left 86 once the list has its line; draws at 111       |
 * | the same with its warnings behind a badge                            | (no list room)                                      | names 86 px and draws at it                                                          |
 * | a frame's point layer in a 60 × 60 frame                             | (first push: "70 px wide and 62 px tall", its box)  | names the frame's 60 × 60 and the frame size 94 × 86, which draws                    |
 * | a plain view with a warning, too short once the list takes its room  | negative marks under the list                       | refused, the warning kept beside the refusal, settled in one render                  |
 * | a frame layer whose frame is too short                               | negative marks in the layer                         | that layer refused in its place and in the frame's warning list                      |
 * | a keyed chart narrow and short: the key's rows shrink with the width | (4edd525: height searched at the narrow width)      | names the width only, the height at that width being enough                          |
 * | a view whose chart says one more notice when narrow                  | (4edd525: the refusal's own list line counted)      | the entries settled at each size, the refusal's line never counted                   |
 * | a fractional or not-a-number size; an axis that never has room       | drawn                                               | said rounded down / as given; the size named is whole; past 2^20 px the cap is named |
 * | any chart given room                                                 | drawn                                               | byte-identical (the 71 fingerprints in contract/layers/markup.test)                  |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { VizHistogram } from '../VizHistogram.js';
import { VizBar } from '../VizBar.js';
import { VizScatter } from '../VizScatter.js';
import { VizLine } from '../VizLine.js';
import { VizBoxPlot } from '../VizBoxPlot.js';
import { VizHeatmap } from '../VizHeatmap.js';
import { MIN_PLOT_LENGTH, plotRoomRefusal, type ChartRoom } from './plotRoom.js';
import type { ViewRoom } from './viewRoom.js';
import { TICK_CHAR_PX, TICK_GAP_PX, TICK_LINE_PX } from '../../primitives/scales.js';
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
const CELLS = [{ x0: 0, x1: 10, y: 'a', count: 3 }, { x0: 10, x1: 20, y: 'b', count: 1 }];

/** The other size while one axis is searched. */
const ROOMY = 320;

/** A chart used directly: its noun in the sentence, how it is drawn at a size, and its floors (width at height 320, height at width 320). */
type Direct = readonly [chart: string, noun: string, draw: (width: number, height: number) => JSX.Element, widthFloor: number, heightFloor: number];
const DIRECT: readonly Direct[] = [
  ['histogram', 'histogram', (w, h) => <VizHistogram data={BINS} width={w} height={h} />, 104, 92],
  ['grouped histogram', 'histogram', (w, h) => <VizHistogram data={GROUPED_BINS} groupField="g" width={w} height={h} />, 104, 110],
  ['bar', 'bar chart', (w, h) => <VizBar data={[{ category: 'East', count: 3 }]} width={w} height={h} />, 76, 92],
  ['grouped bar', 'bar chart', (w, h) => <VizBar data={[{ category: 'East', group: 'a', count: 3 }, { category: 'East', group: 'b', count: 1 }]} groupField="g" width={w} height={h} />, 76, 120],
  ['scatter', 'scatter plot', (w, h) => <VizScatter data={[{ id: 'a', x: 1, y: 1 }, { id: 'b', x: 2, y: 3 }]} width={w} height={h} />, 94, 86],
  ['line', 'line chart', (w, h) => <VizLine data={[{ date: '2026-04-01', value: 1 }, { date: '2026-04-02', value: 2 }]} width={w} height={h} />, 194, 86],
  ['box plot', 'box plot', (w, h) => <VizBoxPlot data={BOX} width={w} height={h} />, 88, 88],
  ['heatmap', 'heatmap', (w, h) => <VizHeatmap data={CELLS} width={w} height={h} />, 100, 108],
  // two note lines drawn by the chart itself (a bin outside the given x span, a bin over the given ceiling): the top margin grows by one line
  ['histogram with two note lines', 'histogram', (w, h) => <VizHistogram data={BINS} domain={{ x: [5, 15], y: [0, 5] }} width={w} height={h} />, 84, 103],
];

const refusal = (root: ParentNode): string | undefined => root.querySelector('.vzf-chart-refusal')?.textContent ?? undefined;
const sentence = (noun: string, width: number, height: number, ask: { width?: number; height?: number }): string => {
  const asks = [...(ask.width === undefined ? [] : [`a width of at least ${String(ask.width)} px`]), ...(ask.height === undefined ? [] : [`${ask.width === undefined ? '' : 'at that width '}a height of at least ${String(ask.height)} px${ask.width === undefined ? ' at this width' : ''}`])];
  const short = ask.width !== undefined && ask.height !== undefined ? 'small' : ask.width === undefined ? 'short' : 'narrow';
  return `this ${noun} is ${String(width)} px wide and ${String(height)} px tall, too ${short} to draw its plot readably — give it ${asks.join(' and ')}.`;
};
const rectHeights = (root: ParentNode): number[] => [...root.querySelectorAll('rect[height]')].map((r) => Number(r.getAttribute('height')));
const rectWidths = (root: ParentNode): number[] => [...root.querySelectorAll('rect[width]')].map((r) => Number(r.getAttribute('width')));

/**
 * Every pair of flat tick labels that stand too close, measured the way the axes measure them: labels in one
 * row (one `y`) by their widths (`TICK_CHAR_PX` a character) about where their anchor puts them, labels in one
 * column (one `x`) by a line of text each. Empty when every label is clear of the next.
 */
function crowdedLabels(root: ParentNode): string[] {
  // the axes' labels only: a key's names are laid out by the key (`GroupKey`), each in its own placed group
  const flat = [...root.querySelectorAll('text.vzf-tick')].filter((t) => t.closest('.vzf-group-key') === null && !t.hasAttribute('transform') && (t.textContent ?? '') !== '');
  const by = (attr: 'x' | 'y'): Map<string, Element[]> => {
    const groups = new Map<string, Element[]>();
    for (const t of flat) groups.set(t.getAttribute(attr)!, [...(groups.get(t.getAttribute(attr)!) ?? []), t]);
    return groups;
  };
  const crowded: string[] = [];
  for (const row of by('y').values()) {
    const spans = row
      .map((t) => {
        const at = Number(t.getAttribute('x'));
        const w = (t.textContent ?? '').length * TICK_CHAR_PX;
        const anchor = t.getAttribute('text-anchor') ?? 'start';
        const lo = anchor === 'middle' ? at - w / 2 : anchor === 'end' ? at - w : at;
        return { text: t.textContent ?? '', lo, hi: lo + w };
      })
      .sort((a, b) => a.lo - b.lo);
    spans.forEach((s, i) => { if (i > 0 && s.lo - spans[i - 1]!.hi < TICK_GAP_PX) crowded.push(`${spans[i - 1]!.text}|${s.text}`); });
  }
  for (const column of by('x').values()) {
    const ys = column.map((t) => ({ text: t.textContent ?? '', at: Number(t.getAttribute('y')) })).sort((a, b) => a.at - b.at);
    ys.forEach((s, i) => { if (i > 0 && s.at - ys[i - 1]!.at < TICK_LINE_PX + TICK_GAP_PX) crowded.push(`${ys[i - 1]!.text}/${s.text}`); });
  }
  return crowded;
}

describe('a chart used directly', () => {
  it.each(DIRECT)('%s draws at its height floor, every tick label clear of the next', (_name, _noun, draw, _w, heightFloor) => {
    const { container } = render(draw(ROOMY, heightFloor));
    expect(refusal(container)).toBeUndefined();
    expect(container.querySelector('svg.vzf-chart')).not.toBeNull();
    expect(container.querySelectorAll('text.vzf-tick').length).toBeGreaterThan(0);
    expect(crowdedLabels(container)).toEqual([]);
    expect(rectHeights(container).every((h) => h >= 0)).toBe(true);
  });

  it.each(DIRECT)('%s one pixel under its height floor is refused for its height alone, drawing nothing', (_name, noun, draw, _w, heightFloor) => {
    const { container } = render(draw(ROOMY, heightFloor - 1));
    expect(container.querySelector('svg.vzf-chart')).toBeNull();
    expect(refusal(container)).toBe(sentence(noun, ROOMY, heightFloor - 1, { height: heightFloor }));
  });

  it.each(DIRECT)('%s draws at its width floor, every tick label clear of the next', (_name, _noun, draw, widthFloor) => {
    const { container } = render(draw(widthFloor, ROOMY));
    expect(refusal(container)).toBeUndefined();
    expect(container.querySelector('svg.vzf-chart')).not.toBeNull();
    expect(crowdedLabels(container)).toEqual([]);
    expect(rectWidths(container).every((w) => w >= 0)).toBe(true);
  });

  it.each(DIRECT)('%s one pixel under its width floor is refused for its width alone, drawing nothing', (_name, noun, draw, widthFloor) => {
    const { container } = render(draw(widthFloor - 1, ROOMY));
    expect(container.querySelector('svg.vzf-chart')).toBeNull();
    expect(refusal(container)).toBe(sentence(noun, widthFloor - 1, ROOMY, { width: widthFloor }));
  });

  it.each(DIRECT)('%s at 1 × 1 px is refused naming both, and the size its sentence names draws', (_name, _noun, draw) => {
    const first = render(draw(1, 1));
    const said = refusal(first.container)!;
    expect(said).toContain('too small');
    const [, w, h] = /width of at least (\d+) px and at that width a height of at least (\d+) px/.exec(said)!;
    first.unmount();
    const { container } = render(draw(Number(w), Number(h)));
    expect(container.querySelector('svg.vzf-chart')).not.toBeNull();
    expect(crowdedLabels(container)).toEqual([]);
  });

  it('the old 1 px edge drew labels on each other: a scatter plot at 63 px tall and a box plot at 65 px are refused', () => {
    const scatter = render(DIRECT[4]![2](ROOMY, 63));
    expect(refusal(scatter.container)).toBe(sentence('scatter plot', ROOMY, 63, { height: 86 }));
    scatter.unmount();
    expect(refusal(render(DIRECT[6]![2](ROOMY, 65)).container)).toBe(sentence('box plot', ROOMY, 65, { height: 88 }));
  });

  it('width 20 drew mirrored bins, 0 px bars and a reversed x: each is refused for its width', () => {
    for (const [, noun, draw, widthFloor] of [DIRECT[0]!, DIRECT[2]!, DIRECT[4]!]) {
      const { container, unmount } = render(draw(20, ROOMY));
      expect(refusal(container)).toBe(sentence(noun, 20, ROOMY, { width: widthFloor }));
      unmount();
    }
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

  it('a plain view too narrow is refused for its width, in its place and in its warning list', () => {
    const el = mount(scatterRenderer(), { rows: POINTS, encodings: { x: 'x', y: 'y' }, size: { width: 40, height: 300 } });
    expect(el.querySelector('svg.vzf-chart')).toBeNull();
    const said = refusal(el)!;
    expect(said).toMatch(/^this scatter plot is \d+ px wide and \d+ px tall, too narrow to draw its plot readably — give it a width of at least \d+ px\.$/);
    expect(listed(el).some((text) => text.endsWith(said))).toBe(true);
  });

  it('a frame too short refuses its layer in the layer\'s place and in the frame\'s warning list', () => {
    const el = mount(layeredRenderer({ layers: { h: { kind: 'histogram' } } }), { layers: [{ layerId: 'h', table: 't', rows: BINS, encodings: { x: 'x0', y: 'count' } }], size: { width: 420, height: 60 } }, ['h']);
    const said = el.querySelector('.vzf-frame-layer .vzf-chart-refusal')!.textContent!;
    expect(said).toBe(sentence('histogram', FRAME_LAYER.width, FRAME_LAYER.height, { height: FRAME_LAYER.floor }));
    expect(listed(el).some((text) => text.endsWith(said))).toBe(true);
  });
});

describe('the size a view names is the size its host sets, found through the layout that draws it', () => {
  // a zero on a logarithmic y: one warning, so the view's list takes its room from the chart
  const zeroOnLog = (size: { width: number; height: number }, options: { warningPlacement?: 'badge' } = {}): HTMLElement =>
    mount(scatterRenderer(options), {
      rows: [...POINTS, { id: 'p3', x: 3, y: 0 }],
      encodings: { x: 'x', y: 'y' },
      frame: { y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [1, 10], transform: 'log' } as never },
      size,
    });
  const draws = (el: Element): boolean => refusal(el) === undefined && el.querySelector('svg.vzf-chart') !== null;

  it('a plain view with a warning list names the view height that draws once the list has taken its room, and draws at it', () => {
    // 86 px is the chart's own floor; the list's line comes out of the view's height on top of it
    expect(refusal(zeroOnLog({ width: 94, height: 86 }))).toBe(sentence('scatter plot', 94, 86, { height: 111 }));
    const drawn = zeroOnLog({ width: 94, height: 111 });
    expect(draws(drawn)).toBe(true);
    expect(listed(drawn)).toEqual([expect.stringContaining('no place for zero')]);
    expect(refusal(zeroOnLog({ width: 94, height: 110 }))).toBe(sentence('scatter plot', 94, 110, { height: 111 }));
  });

  it('with its warnings behind a badge the list takes no room, so the chart\'s own floor is the view\'s', () => {
    expect(refusal(zeroOnLog({ width: 94, height: 85 }, { warningPlacement: 'badge' }))).toBe(sentence('scatter plot', 94, 85, { height: 86 }));
    expect(draws(zeroOnLog({ width: 94, height: 86 }, { warningPlacement: 'badge' }))).toBe(true);
  });

  it('a frame\'s layer names the frame\'s size, never its own box, and the frame size it names draws', () => {
    const framed = (width: number, height: number): HTMLElement =>
      mount(layeredRenderer({ layers: { p: { kind: 'point' } } }), { layers: [{ layerId: 'p', table: 't', rows: POINTS, encodings: { x: 'x', y: 'y' } }], size: { width, height } }, ['p']);
    // the layer's own box in a 60 × 60 frame is 70 × 62 px: the frame's plot, clamped at nothing, and the layer's margins
    expect(refusal(framed(60, 60))).toBe(sentence('scatter plot', 60, 60, { width: 94, height: 86 }));
    expect(draws(framed(94, 86))).toBe(true);
    expect(refusal(framed(93, 86))).toBe(sentence('scatter plot', 93, 86, { width: 94 }));
    expect(refusal(framed(94, 85))).toBe(sentence('scatter plot', 94, 85, { height: 86 }));
  });
});

/** A 420 × 60 frame, named as the host sized it (its layer's own box is 68 px tall), and the frame height that draws its histogram layer. */
const FRAME_LAYER = { width: 420, height: 60, floor: 92 };

/** A chart whose plot is its whole size, with no notices, whose labels fit along an axis once the plot is at least that long. */
const bare = (labels: { width?: number; height?: number } = {}): ChartRoom => ({
  layoutAt: (at) => ({ plot: at, entries: 0 }),
  labelsFit: {
    ...(labels.width === undefined ? {} : { width: (length: number) => length >= labels.width! }),
    ...(labels.height === undefined ? {} : { height: (length: number) => length >= labels.height! }),
  },
});

describe('plotRoomRefusal, the words', () => {
  it('says nothing while both axes have their least length', () => {
    expect(plotRoomRefusal('histogram', { width: MIN_PLOT_LENGTH, height: MIN_PLOT_LENGTH }, bare())).toBeUndefined();
  });

  it('asks a plot of at least two lines of tick text and their gap along each axis, and names only the side that is short', () => {
    expect(MIN_PLOT_LENGTH).toBe(2 * TICK_LINE_PX + TICK_GAP_PX);
    expect(plotRoomRefusal('histogram', { width: MIN_PLOT_LENGTH - 1, height: MIN_PLOT_LENGTH }, bare())).toBe(sentence('histogram', 23, 24, { width: 24 }));
  });

  it('names the least size at which the labels fit, found from the size given upward and from below it', () => {
    expect(plotRoomRefusal('scatter plot', { width: 400, height: 50 }, bare({ height: 137 }))).toBe(sentence('scatter plot', 400, 50, { height: 137 }));
    expect(plotRoomRefusal('scatter plot', { width: 0, height: 400 }, bare({ width: 1000 }))).toBe(sentence('scatter plot', 0, 400, { width: 1000 }));
  });

  it('says a fractional size rounded down, and names a whole size', () => {
    expect(plotRoomRefusal('histogram', { width: 67.58, height: 300 }, bare({ width: 68.4 }))).toBe(sentence('histogram', 67.5, 300, { width: 69 }));
  });

  it('names a size that is not a number as it was given, and searches from nothing', () => {
    expect(plotRoomRefusal('heatmap', { width: 300, height: Number.NaN }, bare({ height: 81 }))).toBe(
      'this heatmap is 300 px wide and NaN px tall, too short to draw its plot readably — give it a height of at least 81 px at this width.',
    );
  });

  it('names its largest size, 2^20 px, for an axis that has no room at any size', () => {
    const never: ChartRoom = { layoutAt: (at) => ({ plot: { width: 0, height: at.height }, entries: 0 }) };
    expect(plotRoomRefusal('line chart', { width: 10, height: 10 }, never)).toBe(sentence('line chart', 10, 10, { width: 1 << 20, height: 24 }));
  });

  it('finds the least width first, then the height at that width: a top margin that shrinks with the width is counted', () => {
    // a key that wraps onto a second row, 50 px, below 100 px wide
    const keyed: ChartRoom = { layoutAt: (at) => ({ plot: { width: at.width, height: at.height - (at.width < 100 ? 50 : 0) }, entries: 0 }), labelsFit: { width: (length) => length >= 100 } };
    // at 60 px wide the plot is 10 px tall; at the width that draws it is 60, so the height is not named
    expect(plotRoomRefusal('bar chart', { width: 60, height: 60 }, keyed)).toBe(sentence('bar chart', 60, 60, { width: 100 }));
  });

  it('measures on the layout that will draw: the notices that size has, in the view\'s list, and never the refusal\'s own line', () => {
    // a list taking 20 px a line; a crowded-marks line below 100 px wide on top of one other notice
    const view: ViewRoom = { size: { width: 60, height: 50 }, chartAt: (at, entries) => ({ width: at.width, height: at.height - 20 * entries }) };
    const crowded: ChartRoom = { layoutAt: (at) => ({ plot: at, entries: at.width < 100 ? 2 : 1 }), labelsFit: { width: (length) => length >= 100 } };
    // at 100 px wide one notice is left, so 30 px of the 50 is plot: the height has room and is not named
    expect(plotRoomRefusal('line chart', { width: 60, height: 10 }, crowded, view)).toBe(sentence('line chart', 60, 50, { width: 100 }));
    // a notice count that never settles stops after a few rounds, on the last answer
    const restless: ChartRoom = { layoutAt: (at) => ({ plot: { width: at.width, height: at.height }, entries: at.height % 2 === 0 ? 1 : 0 }) };
    const odd: ViewRoom = { size: { width: 60, height: 60 }, chartAt: (at, entries) => ({ width: at.width, height: at.height - entries }) };
    expect(plotRoomRefusal('line chart', { width: 60, height: 60 }, restless, odd)).toBeUndefined();
  });
});
