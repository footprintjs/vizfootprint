// @vitest-environment jsdom
/**
 * VizScatter's points as three drawings (`./markLayers`): one row of the case
 * table a test. "Built" is a point's element made again by the chart; a point
 * that is not built is handed to React as the element it was, and its node is
 * not written.
 *
 * | case                           | all the points                          | the selection              | the hover                   | in words                                   |
 * |--------------------------------|-----------------------------------------|----------------------------|-----------------------------|--------------------------------------------|
 * | no selection                   | every point, once, no wrapper           | nothing                    | nothing                     | its name alone                             |
 * | a selection                    | not built again                         | dims; only dimmed points built | nothing                 | its name alone                             |
 * | hover only                     | not built again                         | nothing                    | the hovered point alone built | the point's title says `hovered`         |
 * | hover over a selection         | not built again                         | stays                      | laid on the dimmed point    | both on the one point                      |
 * | 0 rows / 1 row                 | none / one                              | —                          | —                           | its name alone                             |
 * | up to 10,000 points            | one pass                                | —                          | —                           | its name alone; no scheduler asked for     |
 * | 10,001 points                  | 1,000, then slices                      | —                          | —                           | `drawing: 1,000 of 10,001 points`          |
 * | drawing                        | the slices so far, each a group         | from ALL rows: a later slice arrives dimmed | from ALL rows: a later slice arrives lit | name + note say how far; `aria-busy`; whole only with the last slice |
 * | selection changes mid-draw     | the draw goes on from where it is       | drawn points take it       | —                           | still drawing                              |
 * | data changes mid-draw          | starts again: first slice of the new data, no old point | —          | —                           | counts of the new data                     |
 * | resize mid-draw                | starts again at the new size; no point at the old size | —           | —                           | still drawing                              |
 * | unmount mid-draw               | the job is cancelled                    | —                          | —                           | nothing                                    |
 * | refused for room               | no point, no draw; a running draw is cancelled | —                   | —                           | the refusal                                |
 * | a draw that fails              | stops where it is                       | —                          | —                           | a note and the name say where and why      |
 * | a thumbnail (inert)            | draws the same                          | —                          | —                           | the note in the picture; nothing announced |
 * | no window (a server render)    | every point                             | —                          | —                           | its name alone                             |
 * | reduced motion                 | a slice appears in place: the layers add no transition or animation (`markLayers/styles.test.ts`) |  |  |                                    |
 * | a point not yet drawn          | has no element to point at; a hover that names its row lights it when it is drawn; the voice does not hold it | | |                               |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../contract/selection.js';
import type { RenderSelection } from '../contract/types.js';
import { createScheduler, manual } from '../scheduler/index.js';
import { hoverPort, type HoverPort } from './hover/index.js';
import { evenSlices, schedulerAsked, type MarkDrawOptions } from './markLayers/index.js';
import { VizScatter, type ScatterDatum, type VizScatterProps } from './VizScatter.js';

polyfillPointerEvent();
afterEach(() => {
  cleanup();
  document.querySelector('.vzf-live-region')?.remove();
  vi.restoreAllMocks();
});

const announced = (): string | undefined => document.querySelector('.vzf-live-region')?.textContent?.replace(/ $/, '') ?? undefined;

/**
 * `n` points on a diagonal, each its own row. `built` names, in order, each point whose element the chart
 * made since the list was last emptied: making a point reads its `category`, which the chart otherwise
 * reads once per data, on the first render.
 */
function points(n: number, tag = 'p') {
  const built: string[] = [];
  const data: ScatterDatum[] = Array.from({ length: n }, (_, at) => {
    const id = `${tag}${String(at)}`;
    return Object.defineProperty({ id, x: at, y: at % 3, row: { id, x: at }, rowIds: [id] }, 'category', { get: () => { built.push(id); return undefined; }, enumerable: true }) as ScatterDatum;
  });
  return { data, built };
}

/** Another view's interval on x: this chart dims the rows outside it. */
const others = (lo: number, hi: number): RenderSelection => selectionForView([{ viewId: 'other', field: 'x', kind: 'interval', value: [lo, hi] }], 'scatter');

/** A scheduler on frames the test turns, and a rule that slices past four points, two a slice. A slice costs `cost` ms of a frame's 8. */
function sliced(cost = 0) {
  const frames = manual();
  const scheduler = createScheduler({ frames });
  let reads = 0;
  // the clock is read before a slice and after it
  const now = (): number => {
    if (++reads % 2 === 0) frames.advance(cost);
    return frames.now();
  };
  const draw: MarkDrawOptions = { slices: evenSlices({ whole: 4, size: 2 }), scheduler: () => scheduler, now };
  return {
    frames, scheduler, draw,
    /** Lets the scheduler arrive and the job start. */
    settle: () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }),
    /** One frame. */
    frame: () => act(async () => { frames.runSlice(); await Promise.resolve(); await Promise.resolve(); }),
  };
}

function show(props: VizScatterProps) {
  const view = render(<VizScatter {...props} />);
  const svg = (): SVGSVGElement => view.container.querySelector('svg.vzf-scatter')!;
  return {
    view, svg,
    dots: (): Element[] => [...view.container.querySelectorAll('circle.vzf-dot')],
    ids: (selector = 'circle.vzf-dot'): string[] => [...view.container.querySelectorAll(selector)].map((dot) => dot.querySelector('title')!.textContent!.split(' · ')[0]!),
    again: (next: VizScatterProps) => view.rerender(<VizScatter {...next} />),
  };
}

describe('VizScatter layers — one pass', () => {
  it('draws every point once with nothing laid on, and says its name alone', () => {
    const { data, built } = points(4);
    const chart = show({ data });
    expect(chart.ids()).toEqual(['p0', 'p1', 'p2', 'p3']);
    // (once for the colours of the data, once for its element)
    expect(built).toEqual(['p0', 'p1', 'p2', 'p3', 'p0', 'p1', 'p2', 'p3']);
    expect(chart.svg().querySelector('.vzf-mark-slice')).toBeNull();
    expect(chart.dots().every((dot) => dot.getAttribute('class') === 'vzf-dot')).toBe(true);
    expect(chart.svg().getAttribute('aria-label')).toBe('scatter of y against x');
    expect(chart.svg().hasAttribute('aria-busy')).toBe(false);
    expect(chart.svg().querySelector('.vzf-drawing-note')).toBeNull();
  });

  it('builds only the points a selection dims, and none when it is the same selection again', () => {
    const { data, built } = points(4);
    const chart = show({ data });
    built.length = 0;
    const selection = others(1, 2);
    chart.again({ data, selection });
    expect(chart.ids('circle.vzf-dim')).toEqual(['p0', 'p3']);
    expect(built).toEqual(['p0', 'p3']);
    built.length = 0;
    chart.again({ data, selection });
    expect(built).toEqual([]);
    // another selection: p0 stays dimmed, p3 is bright again (its plain element, not built), p1 is dimmed
    chart.again({ data, selection: others(2, 3) });
    expect(chart.ids('circle.vzf-dim')).toEqual(['p0', 'p1']);
    expect(built).toEqual(['p0', 'p1']);
    built.length = 0;
    chart.again({ data });
    expect(chart.ids('circle.vzf-dim')).toEqual([]);
    expect(built).toEqual([]);
  });

  it('builds the hovered point alone and writes no other node', async () => {
    const { data, built } = points(4);
    const chart = show({ data });
    const nodes = chart.dots();
    built.length = 0;
    const written = new Set<Element>();
    const watch = new MutationObserver((records) => records.forEach((record) => written.add(record.target.nodeType === 1 ? (record.target as Element) : record.target.parentElement!)));
    watch.observe(chart.svg(), { subtree: true, attributes: true, childList: true, characterData: true });
    chart.again({ data, hover: hoverPort(['p2']) });
    expect(built).toEqual(['p2']);
    expect(chart.ids('circle.vzf-hovered[data-hovered="all"]')).toEqual(['p2']);
    expect(nodes[2]!.querySelector('title')!.textContent).toBe('p2 · x 2 · y 2 · hovered');
    await Promise.resolve();
    expect([...written].every((node) => node === nodes[2] || nodes[2]!.contains(node))).toBe(true);
    expect(chart.dots()).toEqual(nodes);
    // the hover moves: the point it left is its plain element again, the new one is built
    built.length = 0;
    chart.again({ data, hover: hoverPort(['p0']) });
    expect(built).toEqual(['p0']);
    expect(chart.ids('circle.vzf-hovered')).toEqual(['p0']);
    expect(nodes[2]!.querySelector('title')!.textContent).toBe('p2 · x 2 · y 2');
    watch.disconnect();
  });

  it('lays a hover over a selection on the one point', () => {
    const { data, built } = points(4);
    const selection = others(1, 2);
    const chart = show({ data, selection });
    built.length = 0;
    chart.again({ data, selection, hover: hoverPort(['p0', 'p1']) });
    expect(chart.dots().map((dot) => dot.getAttribute('class'))).toEqual(['vzf-dot vzf-dim vzf-hovered', 'vzf-dot vzf-hovered', 'vzf-dot', 'vzf-dot vzf-dim']);
    expect(built).toEqual(['p0', 'p1']);
  });

  it('draws no point for no rows, and one for one', () => {
    const none = show({ data: [] });
    expect(none.dots()).toHaveLength(0);
    // CHANGED ON PURPOSE (an empty chart says why)
    expect(none.svg().getAttribute('aria-label')).toBe('scatter of y against x — nothing is drawn: no rows');
    expect(none.svg().hasAttribute('aria-busy')).toBe(false);
    cleanup();
    const one = show({ data: points(1).data, hover: hoverPort(['p0']) });
    expect(one.ids('circle.vzf-hovered')).toEqual(['p0']);
    expect(one.svg().hasAttribute('aria-busy')).toBe(false);
  });

  it('keeps its points when it is handed the same colours by a new function, and builds them for other colours', () => {
    const { data, built } = points(3);
    const chart = show({ data, colorOf: () => '#111111' });
    built.length = 0;
    chart.again({ data, colorOf: () => '#111111' });
    expect(built).toEqual([]);
    chart.again({ data, colorOf: () => '#222222' });
    expect(new Set(built)).toEqual(new Set(['p0', 'p1', 'p2']));
    expect(chart.dots().every((dot) => dot.getAttribute('fill') === '#222222')).toBe(true);
  });
});

describe('VizScatter layers — the whole-draw count', () => {
  it('draws 10,000 points in one pass and asks for no scheduler; 10,001 start as 1,000 and say so', async () => {
    const asked = vi.fn(() => new Promise<never>(() => {}));
    const whole = show({ data: points(10_000).data, draw: { scheduler: asked } });
    expect(whole.dots()).toHaveLength(10_000);
    expect(whole.svg().querySelector('.vzf-mark-slice')).toBeNull();
    expect(whole.svg().hasAttribute('aria-busy')).toBe(false);
    await act(async () => { await Promise.resolve(); });
    expect(asked).not.toHaveBeenCalled();
    cleanup();

    const big = show({ data: points(10_001).data, draw: { scheduler: asked } });
    expect(big.dots()).toHaveLength(1_000);
    expect(big.svg().querySelectorAll('.vzf-mark-slice')).toHaveLength(1);
    expect(big.svg().getAttribute('aria-busy')).toBe('true');
    expect(big.svg().getAttribute('aria-label')).toBe('scatter of y against x — drawing: 1,000 of 10,001 points');
    expect(big.svg().querySelector('.vzf-drawing-note')!.textContent).toBe('drawing: 1,000 of 10,001 points');
    await act(async () => { await Promise.resolve(); });
    expect(asked).toHaveBeenCalledTimes(1);
    // nothing in these tests asked for the page's own scheduler
    expect(schedulerAsked()).toBe(false);
  });
});

describe('VizScatter layers — in slices', () => {
  it('says how far it has come until its last slice is in, and never looks finished before', async () => {
    // a slice costs 5 ms of the frame's 8: one slice a frame
    const run = sliced(5);
    const drawn = show({ data: points(7).data, draw: run.draw });
    const seen: string[] = [];
    const look = (): void => {
      seen.push(`${String(drawn.dots().length)} dots, ${String(drawn.svg().querySelectorAll('.vzf-mark-slice').length)} groups, busy ${String(drawn.svg().getAttribute('aria-busy'))}, note ${drawn.svg().querySelector('.vzf-drawing-note')?.textContent ?? 'none'}`);
    };
    look();
    expect(drawn.svg().getAttribute('aria-label')).toBe('scatter of y against x — drawing: 2 of 7 points');
    expect(announced()).toBe('drawing 7 points');
    await run.settle();
    for (let frame = 0; frame < 3; frame++) {
      await run.frame();
      look();
    }
    expect(seen).toEqual([
      '2 dots, 1 groups, busy true, note drawing: 2 of 7 points',
      '4 dots, 2 groups, busy true, note drawing: 4 of 7 points',
      '6 dots, 3 groups, busy true, note drawing: 6 of 7 points',
      '7 dots, 4 groups, busy null, note none',
    ]);
    expect(drawn.svg().getAttribute('aria-label')).toBe('scatter of y against x');
    expect(drawn.ids()).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
    expect(announced()).toBe('all 7 points are drawn');
    expect(run.scheduler.pending()).toBe(0);
  });

  it('decides the selection and the hover from ALL rows: a slice that arrives later is already dimmed and lit', async () => {
    const run = sliced();
    const { data, built } = points(6);
    const selection = others(0, 4);
    // p5 is outside the selection and hovered, and is in the last slice
    const chart = show({ data, draw: run.draw, selection, hover: hoverPort(['p5']) });
    expect(chart.ids()).toEqual(['p0', 'p1']);
    expect(chart.ids('circle.vzf-hovered')).toEqual([]);
    expect(chart.ids('circle.vzf-dim')).toEqual([]);
    // not drawn yet, and the chart says it is still drawing
    expect(chart.svg().getAttribute('aria-label')).toContain('drawing: 2 of 6 points');
    await run.settle();
    await run.frame();
    expect(chart.ids()).toEqual(['p0', 'p1', 'p2', 'p3', 'p4', 'p5']);
    expect(chart.dots()[5]!.getAttribute('class')).toBe('vzf-dot vzf-dim vzf-hovered');
    // nothing drawn before it was built again when the slice arrived
    expect(built.slice(-4).every((id) => id === 'p4' || id === 'p5')).toBe(true);
  });

  it('goes on from where it is when the selection changes mid-draw', async () => {
    const run = sliced();
    const { data } = points(6);
    const chart = show({ data, draw: run.draw });
    await run.settle();
    chart.again({ data, draw: run.draw, selection: others(1, 4) });
    // the points drawn take the selection; the draw was not started again
    expect(chart.ids()).toEqual(['p0', 'p1']);
    expect(chart.ids('circle.vzf-dim')).toEqual(['p0']);
    expect(run.scheduler.pending()).toBe(1);
    expect(run.scheduler.log().entries.filter((line) => line.kind === 'start')).toHaveLength(1);
    await run.frame();
    expect(chart.ids('circle.vzf-dim')).toEqual(['p0', 'p5']);
    expect(chart.svg().hasAttribute('aria-busy')).toBe(false);
  });

  it('starts again with the new data when the data changes mid-draw, and leaves no point of the old', async () => {
    const run = sliced();
    const chart = show({ data: points(8).data, draw: run.draw });
    await run.settle();
    chart.again({ data: points(6, 'q').data, draw: run.draw });
    expect(chart.ids()).toEqual(['q0', 'q1']);
    expect(chart.svg().getAttribute('aria-label')).toBe('scatter of y against x — drawing: 2 of 6 points');
    await run.settle();
    expect(run.scheduler.log().entries.filter((line) => line.kind === 'end').map((line) => line.outcome)).toEqual(['cancelled']);
    await run.frame();
    expect(chart.ids()).toEqual(['q0', 'q1', 'q2', 'q3', 'q4', 'q5']);
    expect(chart.svg().querySelector('.vzf-draw-note')).toBeNull();
  });

  it('starts again at the new size on a resize mid-draw, and draws no point at the old size', async () => {
    const run = sliced();
    const { data } = points(6);
    const chart = show({ data, draw: run.draw, width: 520, height: 340 });
    await run.settle();
    const before = chart.dots()[1]!.getAttribute('cx');
    chart.again({ data, draw: run.draw, width: 900, height: 340 });
    expect(chart.svg().getAttribute('viewBox')).toBe('0 0 900 340');
    expect(chart.ids()).toEqual(['p0', 'p1']);
    expect(chart.dots()[1]!.getAttribute('cx')).not.toBe(before);
    expect(chart.svg().getAttribute('aria-busy')).toBe('true');
    await run.settle();
    await run.frame();
    const xs = chart.dots().map((dot) => Number(dot.getAttribute('cx')));
    // every point on the new scale: evenly spaced across the 900-wide plot
    expect(xs).toHaveLength(6);
    expect(new Set(xs.slice(1).map((x, at) => Math.round((x - xs[at]!) * 1000))).size).toBe(1);
  });

  it('cancels its job on unmount', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const run = sliced();
    const chart = show({ data: points(6).data, draw: run.draw });
    await run.settle();
    expect(run.scheduler.pending()).toBe(1);
    chart.view.unmount();
    expect(run.scheduler.pending()).toBe(0);
    expect(run.frames.runSlice()).toBe(false);
    expect(errors).not.toHaveBeenCalled();
  });

  it('draws nothing and has no draw when it is refused for room, and cancels a draw that was running', async () => {
    const run = sliced();
    const { data } = points(6);
    const refused = show({ data, draw: run.draw, width: 60, height: 40 });
    expect(refused.view.container.querySelector('svg.vzf-scatter')).toBeNull();
    expect(refused.view.container.textContent).toMatch(/scatter plot/);
    await run.settle();
    expect(run.scheduler.log().entries).toEqual([]);

    refused.again({ data, draw: run.draw, width: 520, height: 340 });
    expect(refused.ids()).toEqual(['p0', 'p1']);
    await run.settle();
    expect(run.scheduler.pending()).toBe(1);
    refused.again({ data, draw: run.draw, width: 60, height: 40 });
    expect(refused.view.container.querySelector('circle.vzf-dot')).toBeNull();
    await run.settle();
    expect(run.scheduler.pending()).toBe(0);
  });

  it('says where and why a draw failed, in its notes and its name, and keeps the points it has', async () => {
    const { data } = points(6);
    const draw: MarkDrawOptions = { slices: evenSlices({ whole: 4, size: 2 }), scheduler: () => Promise.reject(new Error('offline')) };
    const chart = show({ data, draw });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); });
    const words = 'the drawing failed at 2 of 6 points: the frame scheduler could not be started ("offline")';
    expect(chart.ids()).toEqual(['p0', 'p1']);
    expect(chart.svg().querySelector('.vzf-draw-note')!.textContent).toBe(words);
    expect(chart.svg().getAttribute('aria-label')).toBe(`scatter of y against x — ${words}`);
    expect(chart.svg().hasAttribute('aria-busy')).toBe(false);
    expect(chart.svg().querySelector('.vzf-drawing-note')).toBeNull();
    expect(announced()).toBe(words);
  });

  it('draws the same inside an inert picture, with its note, and announces nothing', async () => {
    const run = sliced();
    const view = render(<div {...{ inert: '' }}><VizScatter data={points(6).data} draw={run.draw} /></div>);
    expect(view.container.querySelector('.vzf-drawing-note')!.textContent).toBe('drawing: 2 of 6 points');
    await run.settle();
    await run.frame();
    expect(view.container.querySelectorAll('circle.vzf-dot')).toHaveLength(6);
    expect(announced()).toBeUndefined();
  });

  it('draws a caption with its point, never ahead of it', async () => {
    const run = sliced();
    const data = points(6).data.map((d) => ({ id: d.id, x: d.x, y: d.y, rowIds: d.rowIds, row: { ...d.row, name: `name ${d.id}` } }));
    const chart = show({ data, draw: run.draw, labelField: 'name', width: 900, height: 500 });
    const captions = (): string[] => [...chart.svg().querySelectorAll('text.vzf-point-label')].map((text) => text.textContent!);
    expect(captions()).toEqual(['name p0', 'name p1']);
    await run.settle();
    await run.frame();
    expect(captions()).toEqual(['name p0', 'name p1', 'name p2', 'name p3', 'name p4', 'name p5']);
  });
});

describe('VizScatter layers — with no window', () => {
  it('draws every point in a server render, and says nothing of drawing', () => {
    const asked = vi.fn();
    const markup = renderToStaticMarkup(<VizScatter data={points(6).data} draw={{ slices: evenSlices({ whole: 4, size: 2 }), scheduler: asked }} />);
    expect(markup.match(/<circle class="vzf-dot"/g)).toHaveLength(6);
    expect(markup).not.toContain('aria-busy');
    expect(markup).not.toContain('drawing');
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('VizScatter layers — the voice', () => {
  const voiced = (say: (keys: readonly string[] | null) => void, keys: readonly string[] | null = null): HoverPort => hoverPort(keys, say);

  it('says a pointed point, keeps saying it across a hover it caused, and takes it back when the point is gone', () => {
    const say = vi.fn();
    const { data, built } = points(4);
    const chart = show({ data, hover: voiced(say) });
    fireEvent.pointerEnter(chart.dots()[1]!, { pointerType: 'mouse' });
    expect(say.mock.calls).toEqual([[['p1']]]);
    // the same picture again: the point is not made again, the chart is asked for it, and nothing more is said
    built.length = 0;
    chart.again({ data, hover: voiced(say) });
    expect(built).toEqual([]);
    expect(say).toHaveBeenCalledTimes(1);
    // the host echoes the hover: the point is lit, and nothing more is said
    built.length = 0;
    chart.again({ data, hover: voiced(say, ['p1']) });
    expect(built).toEqual(['p1']);
    expect(chart.ids('circle.vzf-hovered')).toEqual(['p1']);
    expect(say).toHaveBeenCalledTimes(1);
    // its rows change under the pointer: it says its new ids
    const renamed = data.map((d) => (d.id === 'p1' ? { ...d, category: undefined, rowIds: ['other row'] } : d));
    chart.again({ data: renamed, hover: voiced(say, ['p1']) });
    expect(say.mock.calls.at(-1)).toEqual([['other row']]);
    // it names no row any more: nothing is left to say
    chart.again({ data: data.map((d) => (d.id === 'p1' ? { ...d, category: undefined, rowIds: [] } : d)), hover: voiced(say) });
    expect(say.mock.calls.at(-1)).toEqual([null]);
    say.mockClear();
    fireEvent.pointerEnter(chart.dots()[2]!, { pointerType: 'mouse' });
    // it lists no rows at all
    chart.again({ data: data.map((d) => (d.id === 'p2' ? { id: d.id, x: d.x, y: d.y } : d)), hover: voiced(say) });
    expect(say.mock.calls).toEqual([[['p2']], [null]]);
    say.mockClear();
    fireEvent.pointerEnter(chart.dots()[3]!, { pointerType: 'mouse' });
    chart.again({ data: data.slice(0, 2), hover: voiced(say) });
    expect(say.mock.calls).toEqual([[['p3']], [null]]);
  });

  it('says nothing for a point that lists no rows, pointed at or held across a render', () => {
    const say = vi.fn();
    const data: ScatterDatum[] = [{ id: 'bare', x: 0, y: 0 }, { id: 'p1', x: 1, y: 1, rowIds: ['p1'] }];
    const chart = show({ data, hover: voiced(say) });
    fireEvent.pointerEnter(chart.dots()[0]!, { pointerType: 'mouse' });
    // the same picture again: the point is not made again, so the chart is asked for it, and it has no row to say
    chart.again({ data, hover: voiced(say) });
    fireEvent.pointerLeave(chart.dots()[0]!, { pointerType: 'mouse' });
    expect(say).not.toHaveBeenCalled();
  });

  it('does not hold a point the draw has not reached again', async () => {
    const run = sliced();
    const say = vi.fn();
    const chart = show({ data: points(6).data, draw: run.draw, hover: voiced(say) });
    await run.settle();
    await run.frame();
    fireEvent.pointerEnter(chart.dots()[4]!, { pointerType: 'mouse' });
    expect(say.mock.calls).toEqual([[['p4']]]);
    // the same points in new data: the draw starts again, and p4 is not in the picture
    chart.again({ data: points(6).data, draw: run.draw, hover: voiced(say) });
    expect(chart.ids()).toEqual(['p0', 'p1']);
    expect(say.mock.calls).toEqual([[['p4']], [null]]);
  });

  it('gives its points no handler when the host listens to no hover, and makes them again when it does', () => {
    const { data, built } = points(2);
    const chart = show({ data, hover: hoverPort(null) });
    built.length = 0;
    const say = vi.fn();
    chart.again({ data, hover: voiced(say) });
    expect(new Set(built)).toEqual(new Set(['p0', 'p1']));
    fireEvent.pointerEnter(chart.dots()[0]!, { pointerType: 'mouse' });
    expect(say).toHaveBeenCalledWith(['p0']);
  });
});
