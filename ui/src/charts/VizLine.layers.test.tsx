// @vitest-environment jsdom
/**
 * VizLine's points as three drawings (`./markLayers`): one row of the case
 * table a test. A mark is a point (a placed mean); each series draws its
 * paths, then its dots. "Built" is a dot's element made again by the chart.
 *
 * | case                           | all the points                               | the selection                 | the hover                               | in words                                |
 * |--------------------------------|----------------------------------------------|-------------------------------|-----------------------------------------|-----------------------------------------|
 * | no selection                   | each series' paths then dots, no wrapper     | nothing                       | nothing                                 | its name alone                          |
 * | a selection (the view's own)   | not built again                              | outlines; only outlined dots built | nothing                            | its name alone                          |
 * | hover only                     | not built again                              | nothing                       | the hovered dot alone built; its series' path lit; no other series written | titles say `hovered`, the series how many of its rows |
 * | hover over a selection         | not built again                              | stays                         | laid on the outlined dot                | both on the one dot                     |
 * | 0 rows / 1 row                 | none / one dot and no path                   | —                             | —                                       | its name alone                          |
 * | `dots: 'none'` / `'ends'`      | no dot / the ends of each run                | —                             | the series' path still lights           | —                                       |
 * | up to 10,000 points            | one pass                                     | —                             | —                                       | no scheduler asked for                  |
 * | 10,001 points                  | 1,000, then slices                           | —                             | —                                       | `drawing: 1,000 of 10,001 points`       |
 * | many short series              | a batch of whole series a commit: the commits do not grow with the series | — | — | still drawing until the last batch |
 * | drawing                        | series after series; each slice a group of dots and a group of the path that reaches them, with no gap | from ALL points: a later slice arrives outlined | from ALL points: a later slice arrives lit, and a series' path lights for a row not drawn yet | name + note say how far; `aria-busy`; end labels only with the last slice |
 * | selection changes mid-draw     | the draw goes on from where it is            | drawn dots take it            | —                                       | still drawing                           |
 * | data changes mid-draw          | starts again with the new data; no old mark  | —                             | —                                       | counts of the new data                  |
 * | resize mid-draw                | starts again at the new size                 | —                             | —                                       | still drawing                           |
 * | unmount mid-draw               | the job is cancelled                         | —                             | —                                       | nothing                                 |
 * | refused for room               | no mark, no draw; a running draw is cancelled | —                            | —                                       | the refusal                             |
 * | a draw that fails              | stops where it is                            | —                             | —                                       | a note and the name say where and why   |
 * | a thumbnail (inert)            | draws the same                               | —                             | —                                       | the note in the picture; nothing announced |
 * | no window (a server render)    | every mark                                   | —                             | —                                       | its name alone                          |
 * | focus and hover together       | —                                            | —                             | the pointed dot's rows, then the focused series' again when the pointer leaves | —            |
 * | a dot not yet drawn            | has no element to point at; the voice does not hold it | —                   | lit when its slice arrives              | the chart says it is still drawing      |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../contract/selection.js';
import { createScheduler, manual } from '../scheduler/index.js';
import { hoverPort, type HoverPort } from './hover/index.js';
import { evenSlices, type MarkDrawOptions } from './markLayers/index.js';
import { VizLine, type LinePoint, type VizLineProps } from './VizLine.js';

polyfillPointerEvent();
afterEach(() => {
  cleanup();
  document.querySelector('.vzf-live-region')?.remove();
  vi.restoreAllMocks();
});

const announced = (): string | undefined => document.querySelector('.vzf-live-region')?.textContent?.replace(/ $/, '') ?? undefined;

const day = (at: number): string => `2024-01-${String(at + 1).padStart(2, '0')}`;

/** `n` days a series, one row a point: row ids `a0…`, `b0…` (or `r0…` with no series). */
function dated(n: number, series: readonly (string | undefined)[] = [undefined], tag = ''): LinePoint[] {
  return series.flatMap((name, s) => Array.from({ length: n }, (_, at) => ({ date: day(at), value: at + s * 10, ...(name === undefined ? {} : { series: name }), rowIds: [`${tag}${name ?? 'r'}${String(at)}`] })));
}

/** One point a row on a run of numbers: the view's own interval outlines the points inside it. */
const numbered = (n: number): LinePoint[] => Array.from({ length: n }, (_, at) => ({ at, value: at % 4, rowIds: [`n${String(at)}`] }));
const own = (lo: number, hi: number) => selectionForView([{ viewId: 'line', field: 'at', kind: 'interval', value: [lo, hi] }], 'line');

/**
 * A date formatter that keeps the days it was asked for: the chart asks it once for each dot it makes. It also
 * asks for its tick labels on every render, so `built` leaves the tick days out and a test reads the others.
 */
function formatter(ticks: readonly number[]) {
  const asked: string[] = [];
  const formatDate = (key: string): string => { asked.push(key); return key; };
  const skip = new Set(ticks.map(day));
  return { formatDate, built: (): string[] => asked.filter((key) => !skip.has(key)), reset: (): void => { asked.length = 0; } };
}

/** A scheduler on frames the test turns, and a rule that slices past four points, three a slice. A slice costs `cost` ms of a frame's 8. */
function sliced(cost = 0) {
  const frames = manual();
  const scheduler = createScheduler({ frames });
  let reads = 0;
  const now = (): number => {
    if (++reads % 2 === 0) frames.advance(cost);
    return frames.now();
  };
  const draw: MarkDrawOptions = { slices: evenSlices({ whole: 4, size: 3 }), scheduler: () => scheduler, now };
  return {
    frames, scheduler, draw,
    settle: () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }),
    frame: () => act(async () => { frames.runSlice(); await Promise.resolve(); await Promise.resolve(); }),
  };
}

function show(props: VizLineProps) {
  const view = render(<VizLine {...props} />);
  const svg = (): SVGSVGElement => view.container.querySelector('svg.vzf-line')!;
  return {
    view, svg,
    dots: (selector = 'circle.vzf-line-dot'): Element[] => [...view.container.querySelectorAll(selector)],
    /** Each dot by the start of its title: its day (and its series). */
    names: (selector = 'circle.vzf-line-dot'): string[] => [...view.container.querySelectorAll(selector)].map((dot) => dot.querySelector('title')!.textContent!.split(' · mean')[0]!),
    paths: (): Element[] => [...view.container.querySelectorAll('path.vzf-line-path')],
    series: (): Element[] => [...view.container.querySelectorAll('g.vzf-line-series')],
    again: (next: VizLineProps) => view.rerender(<VizLine {...next} />),
  };
}

/** The vertices a path's `d` joins, as `x,y` pairs. */
const vertices = (path: Element): string[] => path.getAttribute('d')!.split(' ').map((step) => step.slice(1));

describe('VizLine layers — one pass', () => {
  it('draws each series as its paths then its dots, with nothing laid on and no wrapper', () => {
    const chart = show({ data: dated(3, ['a', 'b']) });
    expect(chart.series().map((group) => [...group.children].map((mark) => `${mark.tagName}.${mark.getAttribute('class')!}`))).toEqual([
      ['path.vzf-line-path', 'circle.vzf-line-dot', 'circle.vzf-line-dot', 'circle.vzf-line-dot'],
      ['path.vzf-line-path', 'circle.vzf-line-dot', 'circle.vzf-line-dot', 'circle.vzf-line-dot'],
    ]);
    expect(chart.svg().querySelector('.vzf-mark-slice')).toBeNull();
    expect(chart.svg().getAttribute('aria-label')).toBe('value over date');
    expect(chart.svg().hasAttribute('aria-busy')).toBe(false);
    expect(chart.paths().map((path) => vertices(path).length)).toEqual([3, 3]);
  });

  it("builds only the dots the view's own interval outlines, on a run of numbers", () => {
    const data = numbered(6);
    const chart = show({ data, viewId: 'line', dateField: 'at' });
    const nodes = chart.dots();
    chart.again({ data, viewId: 'line', dateField: 'at', selection: own(2, 3) });
    expect(chart.dots().map((dot) => dot.getAttribute('class'))).toEqual(['vzf-line-dot', 'vzf-line-dot', 'vzf-line-dot vzf-selected', 'vzf-line-dot vzf-selected', 'vzf-line-dot', 'vzf-line-dot']);
    expect(chart.dots()).toEqual(nodes);
    chart.again({ data, viewId: 'line', dateField: 'at' });
    expect(chart.dots('circle.vzf-selected')).toHaveLength(0);
  });

  it('outlines a band by the slots the view keeps, or leaves out', () => {
    const data: LinePoint[] = ['Formal', 'Casual', 'Party'].map((category, at) => ({ category, value: at, rowIds: [category] }));
    const kept = selectionForView([{ viewId: 'line', field: 'shelf', kind: 'match', value: { values: ['Casual'] } }], 'line');
    const left = selectionForView([{ viewId: 'line', field: 'shelf', kind: 'match', value: { values: ['Party'], exclude: true } }], 'line');
    const chart = show({ data, viewId: 'line', dateField: 'shelf', selection: kept });
    expect(chart.dots().map((dot) => dot.getAttribute('class'))).toEqual(['vzf-line-dot', 'vzf-line-dot vzf-selected', 'vzf-line-dot']);
    chart.again({ data, viewId: 'line', dateField: 'shelf', selection: left });
    expect(chart.dots().map((dot) => dot.getAttribute('class'))).toEqual(['vzf-line-dot', 'vzf-line-dot', 'vzf-line-dot vzf-excluded']);
    // a selection that holds none of this view's own outlines nothing
    chart.again({ data, viewId: 'line', dateField: 'shelf', selection: selectionForView([], 'line') });
    expect(chart.dots().every((dot) => dot.getAttribute('class') === 'vzf-line-dot')).toBe(true);
  });

  it("builds the hovered dot alone, lights its series' path, and writes nothing of another series", async () => {
    // eight days: the ticks are days 0, 4 and 7
    const days = formatter([0, 4, 7]);
    const data = dated(8, ['a', 'b']);
    const chart = show({ data, formatDate: days.formatDate });
    const nodes = chart.dots();
    days.reset();
    const written = new Set<Element>();
    const watch = new MutationObserver((records) => records.forEach((record) => written.add(record.target.nodeType === 1 ? (record.target as Element) : record.target.parentElement!)));
    watch.observe(chart.svg(), { subtree: true, attributes: true, childList: true, characterData: true });

    chart.again({ data, formatDate: days.formatDate, hover: hoverPort(['a2']) });
    expect(days.built()).toEqual([day(2)]);
    expect(chart.names('circle.vzf-hovered[data-hovered="all"]')).toEqual([`${day(2)} · a`]);
    expect(nodes[2]!.querySelector('title')!.textContent).toBe(`${day(2)} · a · mean value 2 (1 row) · hovered`);
    // the series holds eight rows and one is hovered
    const [a, b] = chart.series();
    expect(a!.querySelector('path')!.getAttribute('class')).toBe('vzf-line-path vzf-hovered');
    expect(a!.querySelector('path')!.getAttribute('data-hovered')).toBe('some');
    expect(a!.querySelector('path > title')!.textContent).toBe('a · 1 of 8 rows hovered');
    await Promise.resolve();
    expect([...written].every((node) => a!.contains(node))).toBe(true);
    expect([...written].some((node) => b!.contains(node))).toBe(false);
    expect(chart.dots()).toEqual(nodes);

    // the hover moves to the other series: each dot it left is its plain element again
    days.reset();
    chart.again({ data, formatDate: days.formatDate, hover: hoverPort(['b5']) });
    expect(days.built()).toEqual([day(5)]);
    expect(a!.querySelector('path')!.getAttribute('class')).toBe('vzf-line-path');
    expect(a!.querySelector('path > title')).toBeNull();
    expect(b!.querySelector('path')!.getAttribute('class')).toBe('vzf-line-path vzf-hovered');
    watch.disconnect();
  });

  it('builds no dot on a render that changes nothing, and every dot for another formatter', () => {
    const days = formatter([0, 4, 7]);
    const data = dated(8);
    const chart = show({ data, formatDate: days.formatDate });
    days.reset();
    chart.again({ data, formatDate: days.formatDate });
    expect(days.built()).toEqual([]);
    const other = formatter([0, 4, 7]);
    chart.again({ data, formatDate: other.formatDate });
    expect(other.built()).toEqual([1, 2, 3, 5, 6].map(day));
  });

  it('lays a hover over an outline on the one dot', () => {
    const data = numbered(4);
    const chart = show({ data, viewId: 'line', dateField: 'at', selection: own(1, 2), hover: hoverPort(['n1', 'n3']) });
    expect(chart.dots().map((dot) => dot.getAttribute('class'))).toEqual(['vzf-line-dot', 'vzf-line-dot vzf-selected vzf-hovered', 'vzf-line-dot vzf-selected', 'vzf-line-dot vzf-hovered']);
  });

  it('draws nothing for no rows, and one dot with no path for one', () => {
    const none = show({ data: [] });
    expect(none.series()).toHaveLength(0);
    expect(none.svg().hasAttribute('aria-busy')).toBe(false);
    cleanup();
    const one = show({ data: dated(1) });
    expect(one.dots()).toHaveLength(1);
    expect(one.paths()).toHaveLength(0);
    expect(one.svg().getAttribute('aria-label')).toBe('value over date');
  });

  it('draws no dot, or the ends of each run, as it is told, and the path still lights', () => {
    const data = dated(5, ['a']);
    const none = show({ data, dots: 'none', hover: hoverPort(['a2']) });
    expect(none.dots()).toHaveLength(0);
    expect(none.paths()[0]!.getAttribute('class')).toBe('vzf-line-path vzf-hovered');
    cleanup();
    const ends = show({ data, dots: 'ends', hover: hoverPort(['a2', 'a4']) });
    expect(ends.names()).toEqual([`${day(0)} · a`, `${day(4)} · a`]);
    expect(ends.names('circle.vzf-hovered')).toEqual([`${day(4)} · a`]);
    expect(ends.paths()[0]!.querySelector('title')!.textContent).toBe('a · 2 of 5 rows hovered');
  });

  it('keeps its marks for the same colours from a new function', () => {
    const days = formatter([0, 4, 7]);
    const data = dated(8, ['a']);
    const chart = show({ data, formatDate: days.formatDate, colorOf: () => '#111111' });
    days.reset();
    chart.again({ data, formatDate: days.formatDate, colorOf: () => '#111111' });
    expect(days.built()).toEqual([]);
    chart.again({ data, formatDate: days.formatDate, colorOf: () => '#222222' });
    expect(days.built()).toEqual([1, 2, 3, 5, 6].map(day));
    expect(chart.paths()[0]!.getAttribute('stroke')).toBe('#222222');
  });
});

describe('VizLine layers — the whole-draw count', () => {
  it('draws 10,000 points in one pass and asks for no scheduler; 10,001 start as 1,000 and say so', async () => {
    const asked = vi.fn(() => new Promise<never>(() => {}));
    const whole = show({ data: numbered(10_000), dateField: 'at', draw: { scheduler: asked } });
    expect(whole.dots()).toHaveLength(10_000);
    expect(whole.svg().querySelector('.vzf-mark-slice')).toBeNull();
    await act(async () => { await Promise.resolve(); });
    expect(asked).not.toHaveBeenCalled();
    cleanup();

    const big = show({ data: numbered(10_001), dateField: 'at', draw: { scheduler: asked } });
    expect(big.dots()).toHaveLength(1_000);
    expect(big.svg().getAttribute('aria-busy')).toBe('true');
    expect(big.svg().getAttribute('aria-label')).toBe('value over at — drawing: 1,000 of 10,001 points');
    expect(big.svg().querySelector('.vzf-drawing-note')!.textContent).toBe('drawing: 1,000 of 10,001 points');
    // the first slice's path reaches its last dot
    expect(vertices(big.paths()[0]!)).toHaveLength(1_000);
    await act(async () => { await Promise.resolve(); });
    expect(asked).toHaveBeenCalledTimes(1);
  });
});

describe('VizLine layers — in slices', () => {
  it('draws series after series, joins the path across slices, and is whole only with its last slice', async () => {
    const run = sliced(5);
    const data = dated(5, ['a', 'b']);
    const chart = show({ data, draw: run.draw, endLabels: true });
    const whole = renderToStaticMarkup(<VizLine data={data} endLabels />);
    const seen: string[] = [];
    const look = (): void => {
      const [a, b] = chart.series();
      seen.push(`a ${String(a!.querySelectorAll('circle').length)} dots ${String(a!.querySelectorAll('path').length)} paths, b ${String(b!.querySelectorAll('circle').length)} dots ${String(b!.querySelectorAll('path').length)} paths, busy ${String(chart.svg().getAttribute('aria-busy'))}, labels ${String(chart.svg().querySelectorAll('.vzf-line-end-label').length)}`);
    };
    look();
    expect(chart.svg().getAttribute('aria-label')).toBe('value over date — drawing: 3 of 10 points');
    expect(chart.svg().hasAttribute('aria-description')).toBe(false);
    expect(announced()).toBe('drawing 10 points');
    await run.settle();
    for (let frame = 0; frame < 3; frame++) {
      await run.frame();
      look();
    }
    expect(seen).toEqual([
      'a 3 dots 1 paths, b 0 dots 0 paths, busy true, labels 0',
      // the second batch ends series a and starts series b: one point of b has a dot and no path yet
      'a 5 dots 2 paths, b 1 dots 0 paths, busy true, labels 0',
      'a 5 dots 2 paths, b 4 dots 1 paths, busy true, labels 0',
      'a 5 dots 2 paths, b 5 dots 2 paths, busy null, labels 2',
    ]);
    expect(chart.svg().getAttribute('aria-label')).toBe('value over date');
    expect(chart.svg().getAttribute('aria-description')).toBe('Named line series: a, b');
    expect(announced()).toBe('all 10 points are drawn');
    // each slice is a group of its path and a group of its dots, paths first
    const [a] = chart.series();
    expect([...a!.children].map((group) => `${group.tagName}.${group.getAttribute('class')!}>${group.firstElementChild!.tagName}`)).toEqual(['g.vzf-mark-slice>path', 'g.vzf-mark-slice>path', 'g.vzf-mark-slice>circle', 'g.vzf-mark-slice>circle']);
    // the two pieces meet: the second starts at the first's last vertex, and together they are the whole line
    const [first, second] = [...a!.querySelectorAll('path')].map(vertices);
    expect(second![0]).toBe(first!.at(-1));
    const one = document.createElement('div');
    one.innerHTML = whole;
    expect([...first!, ...second!.slice(1)]).toEqual(vertices(one.querySelector('path.vzf-line-path')!));
    // series b, begun by a single point at the end of a batch, is the whole line too
    const [, b] = chart.series();
    const [third, fourth] = [...b!.querySelectorAll('path')].map(vertices);
    expect(fourth![0]).toBe(third!.at(-1));
    expect([...third!, ...fourth!.slice(1)]).toEqual(vertices(one.querySelectorAll('path.vzf-line-path')[1]!));
    // and the dots are the dots of one pass
    expect(chart.dots().map((dot) => dot.outerHTML)).toEqual([...one.querySelectorAll('circle.vzf-line-dot')].map((dot) => dot.outerHTML));
  });

  it('draws many short series a batch of series at a time, not a series a frame', async () => {
    // eight series of two points, four points a batch: four batches, where a slice a commit took eight
    const frames = manual();
    const scheduler = createScheduler({ frames });
    let reads = 0;
    const now = (): number => { if (++reads % 2 === 0) frames.advance(5); return frames.now(); };
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const data = dated(2, names);
    const chart = show({ data, draw: { slices: evenSlices({ whole: 4, size: 4 }), scheduler: () => scheduler, now } });
    const drawn = (): string => chart.series().map((series) => String(series.querySelectorAll('circle').length)).join('');
    const seen = [drawn()];
    expect(chart.svg().getAttribute('aria-label')).toBe('value over date — drawing: 4 of 16 points');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    for (let frame = 0; frame < 3; frame++) {
      await act(async () => { frames.runSlice(); await Promise.resolve(); await Promise.resolve(); });
      seen.push(`${drawn()} ${String(chart.svg().getAttribute('aria-busy'))}`);
    }
    // two whole series a frame (a slice of 5 ms in a frame of 8: one batch a frame), and whole with the fourth batch
    expect(seen).toEqual(['22000000', '22220000 true', '22222200 true', '22222222 null']);
    expect(scheduler.pending()).toBe(0);
    // every series has its path, and the marks are the marks of one pass
    expect(chart.paths()).toHaveLength(8);
    const one = document.createElement('div');
    one.innerHTML = renderToStaticMarkup(<VizLine data={data} />);
    expect(chart.dots().map((dot) => dot.outerHTML)).toEqual([...one.querySelectorAll('circle.vzf-line-dot')].map((dot) => dot.outerHTML));
    expect(chart.paths().map((path) => path.getAttribute('d'))).toEqual([...one.querySelectorAll('path.vzf-line-path')].map((path) => path.getAttribute('d')));
  });

  it('decides the outline and the hover from ALL points: a later slice arrives outlined and lit', async () => {
    const run = sliced();
    const data = numbered(6);
    // n5 is in the last slice: outlined by the view's own interval, and hovered
    const chart = show({ data, viewId: 'line', dateField: 'at', draw: run.draw, selection: own(4, 5), hover: hoverPort(['n5']) });
    expect(chart.dots()).toHaveLength(3);
    expect(chart.dots('circle.vzf-hovered')).toHaveLength(0);
    // its series' path is lit already: the series' hover is of all its rows, drawn or not
    expect(chart.paths()[0]!.querySelector('title')!.textContent).toBe('value · 1 of 6 rows hovered');
    expect(chart.svg().getAttribute('aria-label')).toContain('drawing: 3 of 6 points');
    await run.settle();
    await run.frame();
    expect(chart.dots().map((dot) => dot.getAttribute('class')).slice(3)).toEqual(['vzf-line-dot', 'vzf-line-dot vzf-selected', 'vzf-line-dot vzf-selected vzf-hovered']);
    expect(chart.paths().every((path) => path.getAttribute('class') === 'vzf-line-path vzf-hovered')).toBe(true);
  });

  it('goes on from where it is when the selection changes mid-draw', async () => {
    const run = sliced();
    const data = numbered(6);
    const chart = show({ data, viewId: 'line', dateField: 'at', draw: run.draw });
    await run.settle();
    chart.again({ data, viewId: 'line', dateField: 'at', draw: run.draw, selection: own(1, 4) });
    expect(chart.dots()).toHaveLength(3);
    expect(chart.dots('circle.vzf-selected')).toHaveLength(2);
    expect(run.scheduler.log().entries.filter((line) => line.kind === 'start')).toHaveLength(1);
    await run.frame();
    expect(chart.dots('circle.vzf-selected')).toHaveLength(4);
    expect(chart.svg().hasAttribute('aria-busy')).toBe(false);
  });

  it('starts again with the new data when the data changes mid-draw, and leaves no mark of the old', async () => {
    const run = sliced();
    const chart = show({ data: dated(8, ['a']), draw: run.draw });
    await run.settle();
    chart.again({ data: dated(6, ['q']), draw: run.draw });
    expect(chart.names()).toEqual([0, 1, 2].map((at) => `${day(at)} · q`));
    expect(chart.svg().getAttribute('aria-label')).toBe('value over date — drawing: 3 of 6 points');
    await run.settle();
    expect(run.scheduler.log().entries.filter((line) => line.kind === 'end').map((line) => line.outcome)).toEqual(['cancelled']);
    await run.frame();
    expect(chart.names()).toHaveLength(6);
    expect(chart.names().every((name) => name.endsWith(' · q'))).toBe(true);
  });

  it('starts again at the new size on a resize mid-draw', async () => {
    const run = sliced();
    const data = dated(6);
    const chart = show({ data, draw: run.draw, width: 520, height: 340 });
    await run.settle();
    const before = chart.dots()[2]!.getAttribute('cx');
    chart.again({ data, draw: run.draw, width: 900, height: 340 });
    expect(chart.dots()).toHaveLength(3);
    expect(chart.dots()[2]!.getAttribute('cx')).not.toBe(before);
    expect(chart.svg().getAttribute('aria-busy')).toBe('true');
    await run.settle();
    await run.frame();
    const xs = chart.dots().map((dot) => Number(dot.getAttribute('cx')));
    expect(new Set(xs.slice(1).map((x, at) => Math.round((x - xs[at]!) * 1000))).size).toBe(1);
    // the path was spelled again for the new size: it ends where the last dot is
    expect(vertices(chart.paths().at(-1)!).at(-1)).toBe(`${chart.dots().at(-1)!.getAttribute('cx')!},${chart.dots().at(-1)!.getAttribute('cy')!}`);
  });

  it('cancels its job on unmount', async () => {
    const run = sliced();
    const chart = show({ data: dated(6), draw: run.draw });
    await run.settle();
    expect(run.scheduler.pending()).toBe(1);
    chart.view.unmount();
    expect(run.scheduler.pending()).toBe(0);
  });

  it('has no draw when it is refused for room, and cancels a draw that was running', async () => {
    const run = sliced();
    const data = dated(6);
    const chart = show({ data, draw: run.draw, width: 60, height: 40 });
    expect(chart.view.container.querySelector('svg.vzf-line')).toBeNull();
    await run.settle();
    expect(run.scheduler.log().entries).toEqual([]);
    chart.again({ data, draw: run.draw });
    await run.settle();
    expect(run.scheduler.pending()).toBe(1);
    chart.again({ data, draw: run.draw, width: 60, height: 40 });
    await run.settle();
    expect(run.scheduler.pending()).toBe(0);
    expect(chart.view.container.querySelector('circle.vzf-line-dot')).toBeNull();
  });

  it('says where and why a draw failed, in its notes and its name', async () => {
    const draw: MarkDrawOptions = { slices: evenSlices({ whole: 4, size: 3 }), scheduler: () => Promise.reject(new Error('offline')) };
    const chart = show({ data: dated(6), draw, endLabels: true });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    const words = 'the drawing failed at 3 of 6 points: the frame scheduler could not be started ("offline")';
    expect(chart.dots()).toHaveLength(3);
    expect(chart.svg().querySelector('.vzf-draw-note')!.textContent).toBe(words);
    expect(chart.svg().getAttribute('aria-label')).toBe(`value over date — ${words}`);
    expect(chart.svg().hasAttribute('aria-busy')).toBe(false);
    expect(chart.svg().querySelector('.vzf-line-end-label')).toBeNull();
    expect(announced()).toBe(words);
  });

  it('draws the same inside an inert picture, with its note, and announces nothing', async () => {
    const run = sliced();
    const view = render(<div {...{ inert: '' }}><VizLine data={dated(6)} draw={run.draw} /></div>);
    expect(view.container.querySelector('.vzf-drawing-note')!.textContent).toBe('drawing: 3 of 6 points');
    await run.settle();
    await run.frame();
    expect(view.container.querySelectorAll('circle.vzf-line-dot')).toHaveLength(6);
    expect(announced()).toBeUndefined();
  });

  it('adds no node for the slices of a series that draws no dot', async () => {
    const run = sliced();
    const chart = show({ data: dated(6), draw: run.draw, dots: 'none' });
    await run.settle();
    await run.frame();
    expect(chart.dots()).toHaveLength(0);
    expect([...chart.series()[0]!.children].map((group) => group.firstElementChild!.tagName)).toEqual(['path', 'path']);
  });
});

describe('VizLine layers — with no window', () => {
  it('draws every mark in a server render, and says nothing of drawing', () => {
    const asked = vi.fn();
    const markup = renderToStaticMarkup(<VizLine data={dated(6)} endLabels draw={{ slices: evenSlices({ whole: 4, size: 3 }), scheduler: asked }} />);
    expect(markup.match(/<circle class="vzf-line-dot"/g)).toHaveLength(6);
    expect(markup).not.toContain('aria-busy');
    expect(markup).not.toContain('drawing');
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('VizLine layers — the voice', () => {
  const voiced = (say: (keys: readonly string[] | null) => void, keys: readonly string[] | null = null): HoverPort => hoverPort(keys, say);

  it('says the focused series, the pointed dot over it, and the series again when the pointer leaves', () => {
    const say = vi.fn();
    const data = dated(3, ['a', 'b']);
    const chart = show({ data, hover: voiced(say) });
    const [a] = chart.series();
    fireEvent.focus(a!);
    expect(say.mock.calls.at(-1)).toEqual([['a0', 'a1', 'a2']]);
    fireEvent.pointerEnter(chart.dots()[4]!, { pointerType: 'mouse' });
    expect(say.mock.calls.at(-1)).toEqual([['b1']]);
    // the host shows that hover: the dot is lit, the focus is where it was, and nothing more is said
    const said = say.mock.calls.length;
    chart.again({ data, hover: voiced(say, ['b1']) });
    expect(chart.names('circle.vzf-hovered')).toEqual([`${day(1)} · b`]);
    expect(say).toHaveBeenCalledTimes(said);
    fireEvent.pointerLeave(chart.dots()[4]!, { pointerType: 'mouse' });
    expect(say.mock.calls.at(-1)).toEqual([['a0', 'a1', 'a2']]);
    fireEvent.blur(a!);
    expect(say.mock.calls.at(-1)).toEqual([null]);
  });

  it("says a pointed path's series", () => {
    const say = vi.fn();
    const chart = show({ data: dated(3, ['a']), hover: voiced(say) });
    fireEvent.pointerEnter(chart.paths()[0]!, { pointerType: 'mouse' });
    expect(say.mock.calls).toEqual([[['a0', 'a1', 'a2']]]);
  });

  it('follows a held dot through updates: new rows are said, and a dot that is gone is taken back', () => {
    const say = vi.fn();
    const data = dated(4, ['a']);
    const chart = show({ data, hover: voiced(say) });
    fireEvent.pointerEnter(chart.dots()[1]!, { pointerType: 'mouse' });
    expect(say.mock.calls).toEqual([[['a1']]]);
    // the same picture again: nothing is said
    chart.again({ data, hover: voiced(say) });
    expect(say).toHaveBeenCalledTimes(1);
    // its rows change
    chart.again({ data: data.map((p, at) => (at === 1 ? { ...p, rowIds: ['other row'] } : p)), hover: voiced(say) });
    expect(say.mock.calls.at(-1)).toEqual([['other row']]);
    // it names no row any more
    chart.again({ data: data.map((p, at) => (at === 1 ? { ...p, rowIds: [] } : p)), hover: voiced(say) });
    expect(say.mock.calls.at(-1)).toEqual([null]);
  });

  it('holds a dot of a series with no name', () => {
    const say = vi.fn();
    const data = dated(4);
    const chart = show({ data, hover: voiced(say) });
    fireEvent.pointerEnter(chart.dots()[2]!, { pointerType: 'mouse' });
    // the same picture again: the dot is not made again, the chart is asked for it by its series (none) and key
    chart.again({ data, hover: voiced(say) });
    expect(say.mock.calls).toEqual([[['r2']]]);
    chart.again({ data: data.map((p, at) => (at === 2 ? { ...p, rowIds: ['other row'] } : p)), hover: voiced(say) });
    expect(say.mock.calls).toEqual([[['r2']], [['other row']]]);
  });

  it.each([
    ['its day leaves the data', (data: LinePoint[]): VizLineProps => ({ data: data.filter((_, at) => at !== 1) })],
    ['its series leaves the data', (): VizLineProps => ({ data: dated(4, ['z']) })],
    ['it stops carrying a dot', (data: LinePoint[]): VizLineProps => ({ data, dots: 'ends' })],
  ])('takes a held dot back when %s', (_what, next) => {
    const say = vi.fn();
    const data = dated(4, ['a']);
    const chart = show({ data, hover: voiced(say) });
    fireEvent.pointerEnter(chart.dots()[1]!, { pointerType: 'mouse' });
    chart.again({ ...next(data), hover: voiced(say) });
    expect(say.mock.calls).toEqual([[['a1']], [null]]);
  });

  it('takes back a held series that leaves the data', () => {
    const say = vi.fn();
    const chart = show({ data: dated(3, ['a']), hover: voiced(say) });
    fireEvent.focus(chart.series()[0]!);
    chart.again({ data: dated(3, ['z']), hover: voiced(say) });
    expect(say.mock.calls).toEqual([[['a0', 'a1', 'a2']], [null]]);
  });

  it('holds a pointed series through updates: the same rows say nothing more, new rows are said', () => {
    const say = vi.fn();
    const data = dated(3, ['a']);
    const chart = show({ data, hover: voiced(say) });
    fireEvent.pointerEnter(chart.paths()[0]!, { pointerType: 'mouse' });
    expect(say.mock.calls).toEqual([[['a0', 'a1', 'a2']]]);
    // the same picture again, and the host showing that hover: the path is asked for, and says nothing more
    chart.again({ data, hover: voiced(say) });
    chart.again({ data, hover: voiced(say, ['a0', 'a1', 'a2']) });
    expect(say).toHaveBeenCalledTimes(1);
    chart.again({ data: data.map((p, at) => (at === 1 ? { ...p, rowIds: ['other row'] } : p)), hover: voiced(say) });
    expect(say.mock.calls.at(-1)).toEqual([['a0', 'other row', 'a2']]);
    fireEvent.pointerLeave(chart.paths()[0]!, { pointerType: 'mouse' });
    expect(say.mock.calls.at(-1)).toEqual([null]);
  });

  it('says nothing for a series whose rows carry no id, pointed at or focused', () => {
    const say = vi.fn();
    const chart = show({ data: dated(3, ['a']).map((p) => ({ ...p, rowIds: [] })), hover: voiced(say) });
    fireEvent.pointerEnter(chart.paths()[0]!, { pointerType: 'mouse' });
    fireEvent.pointerLeave(chart.paths()[0]!, { pointerType: 'mouse' });
    fireEvent.focus(chart.series()[0]!);
    fireEvent.blur(chart.series()[0]!);
    expect(say).not.toHaveBeenCalled();
  });

  it('says a focused series the draw has not reached', async () => {
    const run = sliced();
    const say = vi.fn();
    const chart = show({ data: dated(3, ['a', 'b']), draw: run.draw, hover: voiced(say) });
    await run.settle();
    // series b has no mark yet: its group is there, and takes the focus
    expect(chart.series()[1]!.querySelectorAll('circle, path')).toHaveLength(0);
    fireEvent.focus(chart.series()[1]!);
    expect(say.mock.calls).toEqual([[['b0', 'b1', 'b2']]]);
  });

  it('does not hold a dot the draw has not reached again', async () => {
    const run = sliced();
    const say = vi.fn();
    const chart = show({ data: dated(6, ['a']), draw: run.draw, hover: voiced(say) });
    await run.settle();
    await run.frame();
    fireEvent.pointerEnter(chart.dots()[4]!, { pointerType: 'mouse' });
    expect(say.mock.calls).toEqual([[['a4']]]);
    chart.again({ data: dated(6, ['a']), draw: run.draw, hover: voiced(say) });
    expect(chart.dots()).toHaveLength(3);
    expect(say.mock.calls).toEqual([[['a4']], [null]]);
  });
});
