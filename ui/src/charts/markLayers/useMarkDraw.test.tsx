// @vitest-environment jsdom
/**
 * The draw of one chart's marks (`useMarkDraw.ts`), over the real frame
 * scheduler on frames a test turns by hand.
 *
 * | case                                             | the picture                               | what it says                                         |
 * |--------------------------------------------------|-------------------------------------------|------------------------------------------------------|
 * | a plan in one pass                               | whole from its first render               | nothing; no scheduler is asked for                   |
 * | a sliced plan of one slice                       | whole from its first render               | nothing                                              |
 * | a sliced plan                                    | its first slice, then more each frame     | `drawing N points` once; whole only with the last slice, then `all N points are drawn` |
 * | a frame's deadline                               | as many batches as fit before it, one at least | —                                               |
 * | many short runs                                  | a batch of their slices a commit          | —                                                    |
 * | a new picture mid-draw (other data)              | the new picture's first slice, in the same render; no slice of the old one after | nothing: the old job is cancelled by its owner |
 * | a new plan mid-draw (a resize)                   | the same                                  | the same                                             |
 * | the chart is refused mid-draw (`null`)           | no marks, no draw                         | nothing; the job is cancelled                        |
 * | unmount mid-draw                                 | —                                         | nothing; the job is cancelled, no late update        |
 * | the job fails                                    | stops where it is, `failed`               | `the drawing failed at … of … points: <why>`, kept and announced |
 * | the job is cancelled by another (its key taken)  | stops where it is, `cancelled`            | `the drawing was cancelled at …: <why>`              |
 * | the scheduler cannot be loaded, or throws        | stops at its first slice, `failed`        | `…: the frame scheduler could not be started (<why>)` |
 * | a picture after a stopped draw                   | draws again from its first slice          | the sentence stays until a draw finishes, then goes  |
 * | an end that arrives for a finished draw          | stays whole                               | nothing                                              |
 * | the chart is gone before the scheduler arrives   | —                                         | no job is started                                    |
 * | a step run while the chart is being committed    | nothing moves in that step; the next one draws | —                                               |
 * | a step run for a picture the chart has left      | nothing moves                             | —                                                    |
 * | no browser (a server render), and over its markup | whole                                    | nothing                                              |
 * | inside an inert picture (a thumbnail)            | draws the same                            | nothing is announced                                 |
 * | another noun                                     | —                                         | used in its sentences                                |
 * | no scheduler and no clock given                  | drawn on the page's own, loaded on need   | the same sentences                                   |
 */
import { useLayoutEffect, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { createScheduler, manual, type ManualFrames, type Scheduler } from '../../scheduler/index.js';
import type { DrawJobEnd, DrawScheduler } from './drawScheduler.js';
import { evenSlices, type SlicePlan } from './slices.js';
import { useDrawEnd, useMarkDraw, type MarkDraw, type MarkDrawSetting } from './useMarkDraw.js';

afterEach(() => {
  cleanup();
  document.querySelector('.vzf-live-region')?.remove();
  vi.restoreAllMocks();
});

/** What the library's one live region last said. */
const announced = (): string | undefined => document.querySelector('.vzf-live-region')?.textContent?.replace(/ $/, '') ?? undefined;

const sliced = (marks: number, size = 2): SlicePlan => evenSlices({ whole: 0, size }).plan([marks]);

interface Seen {
  draw: MarkDraw;
  words: string | undefined;
  renders: number;
}

function Chart({ plan, picture, setting, seen, inert, onCommit }: { plan: SlicePlan | null; picture: unknown; setting: MarkDrawSetting; seen: Seen; inert?: boolean; onCommit?: () => void }) {
  const end = useDrawEnd();
  const scope = useRef<SVGSVGElement>(null);
  const draw = useMarkDraw(plan, picture, end, { ...setting, scope });
  seen.draw = draw;
  seen.words = end.words;
  seen.renders += 1;
  useLayoutEffect(() => onCommit?.());
  return <div {...(inert ? { inert: '' } : {})}><svg ref={scope} data-status={draw.status} data-slices={draw.slices} /></div>;
}

/** A chart on the real scheduler, with frames and a clock the test turns. `cost` is what one slice takes on the clock. */
function mount(plan: SlicePlan | null, options: { cost?: number; setting?: MarkDrawSetting; inert?: boolean } = {}) {
  const frames: ManualFrames = manual();
  const scheduler: Scheduler = createScheduler({ frames });
  const asked = vi.fn(() => scheduler);
  const seen: Seen = { draw: undefined as unknown as MarkDraw, words: undefined, renders: 0 };
  // each slice costs `cost` on the frames' own clock: it is read before a slice and after it
  let reads = 0;
  const now = (): number => {
    if (++reads % 2 === 0) frames.advance(options.cost ?? 0);
    return frames.now();
  };
  const setting: MarkDrawSetting = { scheduler: asked, now, ...options.setting };
  const element = (next: { plan: SlicePlan | null; picture: unknown; onCommit?: () => void }) => (
    <Chart plan={next.plan} picture={next.picture} setting={setting} seen={seen} {...(options.inert ? { inert: true } : {})} {...(next.onCommit ? { onCommit: next.onCommit } : {})} />
  );
  const view = render(element({ plan, picture: 'first' }));
  return {
    frames, scheduler, asked, seen, view,
    again: (next: { plan: SlicePlan | null; picture: unknown; onCommit?: () => void }) => view.rerender(element(next)),
    /** Lets the scheduler arrive and its job start. */
    settle: () => act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }),
    /** One frame. */
    frame: (deadline?: number) => act(async () => { frames.runSlice(deadline); await Promise.resolve(); await Promise.resolve(); }),
  };
}

describe('useMarkDraw — a plan in one pass', () => {
  it('is whole from its first render, and asks for no scheduler', async () => {
    const chart = mount(evenSlices().plan([3]));
    expect(chart.seen.draw).toEqual({ slices: 1, marks: 3, total: 3, status: 'whole' });
    await chart.settle();
    expect(chart.asked).not.toHaveBeenCalled();
    expect(announced()).toBeUndefined();
    expect(chart.seen.words).toBeUndefined();
  });

  it('is whole when a sliced plan holds one slice, or none', async () => {
    const one = mount(sliced(2));
    expect(one.seen.draw).toEqual({ slices: 1, marks: 2, total: 2, status: 'whole' });
    await one.settle();
    expect(one.asked).not.toHaveBeenCalled();
    cleanup();
    expect(mount(evenSlices().plan([])).seen.draw).toEqual({ slices: 0, marks: 0, total: 0, status: 'whole' });
  });

  it('has no draw for a chart that refused its size', () => {
    expect(mount(null).seen.draw).toEqual({ slices: 0, marks: 0, total: 0, status: 'whole' });
  });
});

describe('useMarkDraw — a sliced plan', () => {
  it('starts with its first slice, adds slices frame by frame, and is whole only with the last', async () => {
    const chart = mount(sliced(7));
    expect(chart.seen.draw).toEqual({ slices: 1, marks: 2, total: 7, status: 'drawing' });
    expect(announced()).toBe('drawing 7 points');
    await chart.settle();
    expect(chart.asked).toHaveBeenCalledTimes(1);
    expect(chart.scheduler.pending()).toBe(1);

    // a slice that costs nothing on the clock: a frame draws every slice left
    await chart.frame();
    expect(chart.seen.draw).toEqual({ slices: 4, marks: 7, total: 7, status: 'whole' });
    expect(announced()).toBe('all 7 points are drawn');
    expect(chart.scheduler.pending()).toBe(0);
    expect(chart.seen.words).toBeUndefined();
  });

  it('adds a batch of slices a commit: many short runs are not a commit each', async () => {
    // six runs of two marks in batches of four: slices 2+2 | 2+2 | 2+2
    const plan = evenSlices({ whole: 0, size: 4 }).plan([2, 2, 2, 2, 2, 2]);
    expect(plan.slices).toHaveLength(6);
    const chart = mount(plan, { cost: 5 });
    expect(chart.seen.draw).toEqual({ slices: 2, marks: 4, total: 12, status: 'drawing' });
    await chart.settle();
    const renders = chart.seen.renders;
    await chart.frame();
    expect(chart.seen.draw).toEqual({ slices: 4, marks: 8, total: 12, status: 'drawing' });
    // one commit for the two slices
    expect(chart.seen.renders).toBe(renders + 1);
    await chart.frame();
    expect(chart.seen.draw).toEqual({ slices: 6, marks: 12, total: 12, status: 'whole' });
  });

  it('draws in a frame only the slices that fit before its deadline', async () => {
    // each slice costs 3 ms; the scheduler's budget is 8 ms a frame, so a frame fits two
    const chart = mount(sliced(12), { cost: 3 });
    await chart.settle();
    const seen: string[] = [];
    for (let frame = 0; frame < 3; frame++) {
      await chart.frame();
      seen.push(`${String(chart.seen.draw.slices)} ${chart.seen.draw.status}`);
    }
    expect(seen).toEqual(['3 drawing', '5 drawing', '6 whole']);
    expect(chart.seen.draw.marks).toBe(12);
  });

  it('draws one slice a frame when a slice costs more than the frame has', async () => {
    const chart = mount(sliced(8), { cost: 20 });
    await chart.settle();
    const seen: number[] = [];
    for (let frame = 0; frame < 3; frame++) {
      await chart.frame();
      seen.push(chart.seen.draw.slices);
    }
    expect(seen).toEqual([2, 3, 4]);
    expect(chart.seen.draw.status).toBe('whole');
  });

  it('commits each slice by itself', async () => {
    const chart = mount(sliced(8));
    await chart.settle();
    const before = chart.seen.renders;
    await chart.frame();
    // three more slices, three commits
    expect(chart.seen.renders - before).toBe(3);
  });

  it('says its sentences with the noun it is given', async () => {
    const chart = mount(sliced(4), { setting: { noun: ['bar', 'bars'] } });
    expect(announced()).toBe('drawing 4 bars');
    await chart.settle();
    await chart.frame();
    expect(announced()).toBe('all 4 bars are drawn');
  });

  it('announces nothing inside an inert picture, and draws the same', async () => {
    const chart = mount(sliced(4), { inert: true });
    await chart.settle();
    await chart.frame();
    expect(chart.seen.draw.status).toBe('whole');
    expect(announced()).toBeUndefined();
  });
});

describe('useMarkDraw — told nothing', () => {
  it("draws on the page's own scheduler and clock, loaded when the draw needs it", async () => {
    const seen: Seen = { draw: undefined as unknown as MarkDraw, words: undefined, renders: 0 };
    render(<Chart plan={sliced(7)} picture="first" setting={{}} seen={seen} />);
    expect(seen.draw).toEqual({ slices: 1, marks: 2, total: 7, status: 'drawing' });
    await waitFor(() => expect(seen.draw.status).toBe('whole'));
    expect(seen.draw).toEqual({ slices: 4, marks: 7, total: 7, status: 'whole' });
    expect(seen.words).toBeUndefined();
    expect(announced()).toBe('all 7 points are drawn');
  });
});

describe('useMarkDraw — a draw that is superseded', () => {
  it('starts the new picture in the render that brings it, and cancels the old job', async () => {
    const chart = mount(sliced(9), { cost: 3 });
    await chart.settle();
    await chart.frame();
    expect(chart.seen.draw.slices).toBe(3);
    const before = chart.seen.renders;
    chart.again({ plan: sliced(6), picture: 'second' });
    // the very first render of the new picture holds its first slice and nothing of the old
    expect(chart.seen.draw).toEqual({ slices: 1, marks: 2, total: 6, status: 'drawing' });
    expect(chart.view.container.querySelector('svg')!.getAttribute('data-slices')).toBe('1');
    expect(chart.seen.renders - before).toBeLessThanOrEqual(2);
    await chart.settle();
    // the old job ended, cancelled by its owner; the new one waits
    expect(chart.scheduler.pending()).toBe(1);
    expect(chart.scheduler.log().entries.filter((line) => line.kind === 'end').map((line) => line.outcome)).toEqual(['cancelled']);
    expect(chart.seen.words).toBeUndefined();
    await chart.frame(Infinity);
    await chart.frame(Infinity);
    expect(chart.seen.draw).toEqual({ slices: 3, marks: 6, total: 6, status: 'whole' });
  });

  it('starts again for a new plan of the same picture (a resize)', async () => {
    const chart = mount(sliced(9), { cost: 3 });
    await chart.settle();
    await chart.frame();
    chart.again({ plan: sliced(9), picture: 'first' });
    expect(chart.seen.draw).toEqual({ slices: 1, marks: 2, total: 9, status: 'drawing' });
    await chart.settle();
    expect(chart.scheduler.pending()).toBe(1);
  });

  it('has no draw once the chart is refused, and cancels the job', async () => {
    const chart = mount(sliced(9), { cost: 3 });
    await chart.settle();
    chart.again({ plan: null, picture: 'first' });
    expect(chart.seen.draw).toEqual({ slices: 0, marks: 0, total: 0, status: 'whole' });
    await chart.settle();
    expect(chart.scheduler.pending()).toBe(0);
    expect(chart.seen.words).toBeUndefined();
    // a refused chart is not a finished one: nothing more is announced, so it never says its points are drawn
    expect(announced()).toBe('drawing 9 points');
  });

  it('cancels its job on unmount, and updates nothing after', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const chart = mount(sliced(9), { cost: 3 });
    await chart.settle();
    const renders = chart.seen.renders;
    chart.view.unmount();
    await chart.settle();
    expect(chart.scheduler.pending()).toBe(0);
    expect(chart.frames.runSlice()).toBe(false);
    expect(chart.seen.renders).toBe(renders);
    expect(chart.seen.words).toBeUndefined();
    expect(errors).not.toHaveBeenCalled();
  });

  it('starts no job when the chart is gone before the scheduler arrives', async () => {
    const chart = mount(sliced(9));
    chart.view.unmount();
    await chart.settle();
    expect(chart.asked).toHaveBeenCalledTimes(1);
    expect(chart.scheduler.pending()).toBe(0);
    expect(chart.scheduler.log().entries).toEqual([]);
  });
});

/** A scheduler a test ends by hand: it keeps the step and resolves `ended` when told. */
function byHand() {
  const jobs: { step: (deadline: number) => number; end: (end: DrawJobEnd) => void; owner: AbortSignal }[] = [];
  const scheduler: DrawScheduler = {
    startJob: (owner, step) => {
      let end!: (end: DrawJobEnd) => void;
      const ended = new Promise<DrawJobEnd>((resolve) => { end = resolve; });
      jobs.push({ step, end, owner });
      return { ended };
    },
  };
  return { jobs, scheduler };
}

describe('useMarkDraw — a draw that stops short', () => {
  it('says a failed job in words, keeps the marks it has, and stays so until a draw finishes', async () => {
    const hand = byHand();
    const chart = mount(sliced(9), { setting: { scheduler: () => hand.scheduler } });
    await chart.settle();
    // a deadline already past: one slice
    act(() => { hand.jobs[0]!.step(-1); });
    expect(chart.seen.draw.slices).toBe(2);
    await act(async () => { hand.jobs[0]!.end({ outcome: 'failed', words: 'job 1 ("marks of chart 1") failed: its step threw.' }); await Promise.resolve(); });
    expect(chart.seen.draw).toEqual({ slices: 2, marks: 4, total: 9, status: 'failed' });
    expect(chart.seen.words).toBe('the drawing failed at 4 of 9 points: job 1 ("marks of chart 1") failed: its step threw.');
    expect(announced()).toBe(chart.seen.words);

    // the next picture draws from its first slice; the sentence stays while it draws
    chart.again({ plan: sliced(4), picture: 'second' });
    expect(chart.seen.draw).toEqual({ slices: 1, marks: 2, total: 4, status: 'drawing' });
    expect(chart.seen.words).toBe('the drawing failed at 4 of 9 points: job 1 ("marks of chart 1") failed: its step threw.');
    await chart.settle();
    act(() => { hand.jobs[1]!.step(Infinity); });
    expect(chart.seen.draw.status).toBe('whole');
    expect(chart.seen.words).toBeUndefined();
  });

  it('lets a whole picture take the sentence of an earlier draw with it', async () => {
    const hand = byHand();
    const chart = mount(sliced(9), { setting: { scheduler: () => hand.scheduler } });
    await chart.settle();
    await act(async () => { hand.jobs[0]!.end({ outcome: 'failed', words: 'why.' }); await Promise.resolve(); });
    expect(chart.seen.words).toBe('the drawing failed at 2 of 9 points: why.');
    chart.again({ plan: evenSlices().plan([3]), picture: 'small' });
    expect(chart.seen.draw.status).toBe('whole');
    expect(chart.seen.words).toBeUndefined();
  });

  it('says a job cancelled by another, when its key is taken on the real scheduler', async () => {
    const chart = mount(sliced(9), { cost: 3 });
    await chart.settle();
    const taken = chart.scheduler.log().entries.find((line) => line.kind === 'start')!;
    await act(async () => {
      chart.scheduler.startJob(new AbortController().signal, () => 1, { priority: 'draw', key: (taken as { key: string }).key });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(chart.seen.draw).toMatchObject({ slices: 1, status: 'cancelled' });
    expect(chart.seen.words).toMatch(/^the drawing was cancelled at 2 of 9 points: job 1 \("marks of chart \d+"\) was cancelled: /);
    expect(announced()).toBe(chart.seen.words);
  });

  it.each([
    ['is rejected', (): Promise<DrawScheduler> => Promise.reject(new Error('the chunk is gone'))],
    ['throws', (): DrawScheduler => { throw new Error('the chunk is gone'); }],
  ])('says so when the scheduler %s, and stops at its first slice', async (_how, scheduler) => {
    const chart = mount(sliced(9), { setting: { scheduler } });
    await chart.settle();
    expect(chart.seen.draw).toEqual({ slices: 1, marks: 2, total: 9, status: 'failed' });
    expect(chart.seen.words).toBe('the drawing failed at 2 of 9 points: the frame scheduler could not be started ("the chunk is gone")');
  });

  it('ignores an end that arrives for a draw already whole, and one for a chart that has moved on', async () => {
    const hand = byHand();
    const chart = mount(sliced(4), { setting: { scheduler: () => hand.scheduler } });
    await chart.settle();
    act(() => { hand.jobs[0]!.step(Infinity); });
    expect(chart.seen.draw.status).toBe('whole');
    await act(async () => { hand.jobs[0]!.end({ outcome: 'failed', words: 'late.' }); await Promise.resolve(); });
    expect(chart.seen.draw.status).toBe('whole');
    expect(chart.seen.words).toBeUndefined();

    chart.again({ plan: sliced(6), picture: 'second' });
    await chart.settle();
    chart.again({ plan: sliced(6), picture: 'third' });
    await chart.settle();
    expect(hand.jobs[1]!.owner.aborted).toBe(true);
    await act(async () => { hand.jobs[1]!.end({ outcome: 'cancelled', words: 'its owner aborted.' }); await Promise.resolve(); });
    expect(chart.seen.draw).toMatchObject({ slices: 1, status: 'drawing' });
    expect(chart.seen.words).toBeUndefined();
  });

  it('a job that ends done says nothing', async () => {
    const hand = byHand();
    const chart = mount(sliced(4), { setting: { scheduler: () => hand.scheduler } });
    await chart.settle();
    await act(async () => { hand.jobs[0]!.step(Infinity); hand.jobs[0]!.end({ outcome: 'done', words: 'done.' }); await Promise.resolve(); });
    expect(chart.seen.draw.status).toBe('whole');
    expect(chart.seen.words).toBeUndefined();
  });
});

describe('useMarkDraw — a step at the wrong moment', () => {
  it('moves nothing in a step run while the chart is being committed; the next step draws', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const hand = byHand();
    const plan = sliced(9);
    const chart = mount(plan, { setting: { scheduler: () => hand.scheduler } });
    await chart.settle();
    const held = hand.jobs[0]!;
    let progress = -1;
    // a layout effect is inside React's commit: a slice cannot be committed from there
    chart.again({ plan, picture: 'first', onCommit: () => { if (progress < 0) progress = held.step(Infinity); } });
    // the step returned at once, with the progress it had: one slice of five
    expect(progress).toBe(1 / 5);
    expect(errors).toHaveBeenCalled();
    act(() => { held.step(Infinity); });
    expect(chart.seen.draw.status).toBe('whole');
  });

  it('moves nothing in a step run for a picture the chart has left', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const hand = byHand();
    const chart = mount(sliced(9), { setting: { scheduler: () => hand.scheduler } });
    await chart.settle();
    const old = hand.jobs[0]!;
    let progress = -1;
    // the new picture is committed, and the old job's step runs before its owner has aborted it
    chart.again({ plan: sliced(6), picture: 'second', onCommit: () => { if (progress < 0) progress = old.step(Infinity); } });
    expect(progress).toBe(1 / 5);
    expect(chart.seen.draw).toEqual({ slices: 1, marks: 2, total: 6, status: 'drawing' });
    expect(old.owner.aborted).toBe(true);
  });
});

describe('useMarkDraw — with no browser', () => {
  it('draws whole on a server, and stays whole over its markup', async () => {
    const seen: Seen = { draw: undefined as unknown as MarkDraw, words: undefined, renders: 0 };
    const asked = vi.fn();
    const plan = sliced(9);
    const element = <Chart plan={plan} picture="first" setting={{ scheduler: asked }} seen={seen} />;
    const markup = renderToString(element);
    expect(seen.draw).toEqual({ slices: 5, marks: 9, total: 9, status: 'whole' });
    expect(markup).toContain('data-status="whole"');

    const host = document.createElement('div');
    host.innerHTML = markup;
    document.body.appendChild(host);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(host, element));
    expect(seen.draw).toEqual({ slices: 5, marks: 9, total: 9, status: 'whole' });
    expect(asked).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(announced()).toBeUndefined();
    act(() => root.unmount());
    host.remove();
  });
});
