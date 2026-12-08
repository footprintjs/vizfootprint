/**
 * The scheduler's job rules, on a hand-turned frame source with its own clock
 * (`manual`): nothing runs until the test turns a slice, and time moves only
 * when a step spends it. The adapters are in `frames/frames.test.ts`, the
 * budgets in `budget.test.ts`, the log's bound in `log.test.ts`, the laws
 * over random job mixes in `property.test.ts`, and the conformance check in
 * `conformance/conformance.test.ts`.
 *
 * | case                                         | what must happen                                                                                   |
 * |----------------------------------------------|----------------------------------------------------------------------------------------------------|
 * | hover, selection, draw started in reverse    | one slice steps hover, then selection, then draw                                                   |
 * | two jobs of one priority                     | the older first                                                                                    |
 * | the budget is spent by the first step        | the first step always runs; the rest wait for the next slice                                       |
 * | the source's deadline is sooner              | the step is handed the sooner one                                                                  |
 * | a step returns early                         | the rest of the slice goes to the next job; a job is stepped at most once a slice                  |
 * | a hover job started inside a draw's step     | it runs in that same slice, before the lower jobs still waiting                                    |
 * | a newer job with the same key                | the older ends `cancelled` ("replaced by job n"); other keys stay; an ended job's key is free       |
 * | the owner aborted before the start           | the job ends `cancelled` at once, is never stepped, and no slice is asked for                      |
 * | the owner aborts between slices              | `cancelled`; the slice asked for is called off when nothing else waits                             |
 * | the owner aborts during its step             | `cancelled` at once; what the step returns is ignored                                              |
 * | a step returns past its deadline             | an `overrun` line with how far; the end counts it; the job goes on                                 |
 * | a step throws                                | its job alone ends `failed`, with the thrown value; the others run                                 |
 * | a step returns no progress                   | NaN, below 0, above 1, a string, a promise, nothing: `failed`, said in words                       |
 * | every job                                    | ends exactly once: `ended` settles once, `end()` never changes, a late abort does nothing          |
 * | a port breaks its laws                       | request throws or runs inside itself: the waiting jobs fail in words; a stale run, no cancel, a    |
 * |                                              | throwing cancel, a bad or throwing budget, a bad deadline: a `port` line, and the jobs go on        |
 * | bad arguments                                | a sentence thrown at the call: owner, step, priority, key, frames, budget                          |
 * | no frame source given                        | animation frames where the host has them, else a timer                                             |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScheduler, fixed, manual, PRIORITIES, type BudgetRule, type FrameSource, type JobPriority, type Scheduler } from './index.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const owner = () => new AbortController();

/** A scheduler on a hand-turned source, an 8 ms budget, and a list of every step taken. */
function setup(budget: BudgetRule = fixed(8)) {
  const frames = manual();
  const scheduler = createScheduler({ frames, budget });
  const taken: string[] = [];
  /** A step that spends `cost` ms and finishes after `steps` steps. */
  const work = (name: string, cost: number, steps = 1) => {
    let done = 0;
    return () => {
      taken.push(name);
      frames.advance(cost);
      done += 1;
      return done / steps;
    };
  };
  return { frames, scheduler, taken, work };
}

const kinds = (scheduler: Scheduler) => scheduler.log().entries.map((entry) => entry.kind);
const ports = (scheduler: Scheduler) => scheduler.log().entries.filter((entry) => entry.kind === 'port').map((entry) => entry.words);

describe('priorities', () => {
  it('steps hover, then selection, then draw, whatever order they started in', () => {
    const { frames, scheduler, taken, work } = setup();
    for (const priority of ['draw', 'selection', 'hover'] as JobPriority[]) scheduler.startJob(owner().signal, work(priority, 1), { priority });
    expect(frames.runSlice()).toBe(true);
    expect(taken).toEqual(['hover', 'selection', 'draw']);
    expect(PRIORITIES).toEqual(['hover', 'selection', 'draw']);
  });

  it('steps the older of two jobs of one priority first', () => {
    const { frames, scheduler, taken, work } = setup();
    scheduler.startJob(owner().signal, work('first', 1), { priority: 'draw' });
    scheduler.startJob(owner().signal, work('second', 1), { priority: 'draw' });
    frames.runSlice();
    expect(taken).toEqual(['first', 'second']);
  });

  it('runs a hover job started inside a draw step in that same slice, before the draws still waiting', () => {
    const { frames, scheduler, taken, work } = setup(fixed(100));
    scheduler.startJob(owner().signal, () => {
      taken.push('draw a');
      scheduler.startJob(owner().signal, work('hover', 1), { priority: 'hover' });
      return 1;
    }, { priority: 'draw' });
    scheduler.startJob(owner().signal, work('draw b', 1), { priority: 'draw' });
    frames.runSlice();
    expect(taken).toEqual(['draw a', 'hover', 'draw b']);
  });
});

describe('the slice deadline', () => {
  it('always runs the first step, and leaves the rest for the next slice once the budget is spent', () => {
    const { frames, scheduler, taken, work } = setup(fixed(8));
    scheduler.startJob(owner().signal, work('big', 20, 2), { priority: 'draw' });
    scheduler.startJob(owner().signal, work('small', 1), { priority: 'draw' });
    frames.runSlice();
    expect(taken).toEqual(['big']);
    expect(frames.armed()).toBe(1);
    frames.runSlice();
    expect(taken).toEqual(['big', 'big']);
    frames.runSlice();
    expect(taken).toEqual(['big', 'big', 'small']);
  });

  it('hands the step the budget from the slice start, or the source deadline when that is sooner', () => {
    const { frames, scheduler } = setup(fixed(8));
    const seen: number[] = [];
    scheduler.startJob(owner().signal, (deadline) => {
      seen.push(deadline);
      return seen.length / 2;
    }, { priority: 'draw' });
    frames.advance(100);
    frames.runSlice();
    frames.runSlice(103);
    expect(seen).toEqual([108, 103]);
  });

  it('gives the rest of the slice to the next job when a step returns early, and steps a job at most once a slice', () => {
    const { frames, scheduler, taken, work } = setup(fixed(8));
    scheduler.startJob(owner().signal, work('quick', 1, 3), { priority: 'hover' });
    scheduler.startJob(owner().signal, work('draw', 2, 3), { priority: 'draw' });
    frames.runSlice();
    expect(taken).toEqual(['quick', 'draw']);
  });
});

describe('replacement', () => {
  it('cancels the older job of a key when a newer one starts, says so, and leaves other keys alone', async () => {
    const { frames, scheduler, taken, work } = setup();
    const old = scheduler.startJob(owner().signal, work('old', 1, 2), { priority: 'draw', key: 'points' });
    const other = scheduler.startJob(owner().signal, work('other', 1, 2), { priority: 'draw', key: 'lines' });
    frames.runSlice();
    const fresh = scheduler.startJob(owner().signal, work('new', 1), { priority: 'draw', key: 'points' });
    expect(old.end()).toMatchObject({ outcome: 'cancelled', words: `job 1 ("points") was cancelled: replaced by job ${fresh.id}.` });
    expect(await old.ended).toBe(old.end());
    expect(other.end()).toBeUndefined();
    frames.runSlice();
    expect(taken).toEqual(['old', 'other', 'other', 'new']);
    expect(fresh.end()?.outcome).toBe('done');
    // an ended job's key is free: a later job with it replaces nothing
    const later = scheduler.startJob(owner().signal, work('later', 1), { priority: 'draw', key: 'points' });
    expect(fresh.end()?.outcome).toBe('done');
    expect(later.key).toBe('points');
  });
});

describe('cancellation by the owner', () => {
  it('ends a job whose owner already aborted at once, never steps it, and asks for no slice', async () => {
    const { frames, scheduler, taken, work } = setup();
    const controller = owner();
    controller.abort();
    const job = scheduler.startJob(controller.signal, work('never', 1), { priority: 'draw' });
    expect(job.end()).toMatchObject({ outcome: 'cancelled', words: 'job 1 was cancelled: its owner was cancelled.' });
    expect((await job.ended).outcome).toBe('cancelled');
    expect(frames.armed()).toBe(0);
    expect(taken).toEqual([]);
    expect(kinds(scheduler)).toEqual(['start', 'end']);
  });

  it('ends a job when its owner aborts between slices, and calls off the slice when nothing else waits', () => {
    const { frames, scheduler, work } = setup();
    const controller = owner();
    const job = scheduler.startJob(controller.signal, work('long', 1, 5), { priority: 'draw' });
    frames.runSlice();
    expect(frames.armed()).toBe(1);
    controller.abort();
    expect(job.end()?.outcome).toBe('cancelled');
    expect(frames.armed()).toBe(0);
    expect(scheduler.pending()).toBe(0);
  });

  it('keeps the slice asked for while another job still waits', () => {
    const { frames, scheduler, work } = setup();
    const controller = owner();
    scheduler.startJob(controller.signal, work('a', 1, 5), { priority: 'draw' });
    scheduler.startJob(owner().signal, work('b', 1, 5), { priority: 'draw' });
    controller.abort();
    expect(frames.armed()).toBe(1);
    expect(scheduler.pending()).toBe(1);
  });

  it('ends a job at once when its owner aborts during its own step, and ignores what the step returns', () => {
    const { frames, scheduler } = setup();
    const controller = owner();
    const job = scheduler.startJob(controller.signal, () => {
      controller.abort();
      return 1;
    }, { priority: 'draw' });
    frames.runSlice();
    expect(job.end()?.outcome).toBe('cancelled');
    expect(job.progress()).toBe(0);
    expect(kinds(scheduler)).toEqual(['start', 'end']);
  });

  it('stops listening to the owner once the job has ended', () => {
    const { frames, scheduler } = setup();
    const controller = owner();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');
    scheduler.startJob(controller.signal, () => 1, { priority: 'draw' });
    frames.runSlice();
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
  });
});

describe('overruns', () => {
  it('logs a step that returns past its deadline, counts it on the end, and lets the job go on', () => {
    const { frames, scheduler, work } = setup(fixed(8));
    const job = scheduler.startJob(owner().signal, work('slow', 10.04, 2), { priority: 'draw' });
    frames.runSlice();
    expect(job.end()).toBeUndefined();
    const overrun = scheduler.log().entries.find((entry) => entry.kind === 'overrun');
    expect(overrun).toEqual({ kind: 'overrun', at: 10.04, job: 1, deadline: 8, by: expect.closeTo(2.04, 5), words: 'job 1 ran 2 ms past its deadline.' });
    frames.runSlice();
    expect(job.end()).toMatchObject({ outcome: 'done', overruns: 2, words: 'job 1 is done. 2 of its steps ran past their deadline.' });
  });

  it('says one overrun in the singular', () => {
    const { frames, scheduler } = setup(fixed(8));
    const job = scheduler.startJob(owner().signal, () => {
      frames.advance(9);
      return 1;
    }, { priority: 'draw', key: 'dots' });
    frames.runSlice();
    expect(job.end()?.words).toBe('job 1 ("dots") is done. 1 of its steps ran past its deadline.');
  });
});

describe('a step that fails', () => {
  it('fails its own job only, with the thrown value, and the others still run', async () => {
    const { frames, scheduler, taken, work } = setup();
    const boom = new Error('boom');
    const bad = scheduler.startJob(owner().signal, () => {
      throw boom;
    }, { priority: 'hover' });
    const good = scheduler.startJob(owner().signal, work('good', 1), { priority: 'draw' });
    frames.runSlice();
    expect(await bad.ended).toEqual({ outcome: 'failed', words: 'job 1 failed: its step threw "boom".', overruns: 0, thrown: boom });
    expect(good.end()?.outcome).toBe('done');
    expect(taken).toEqual(['good']);
    // the log says the end in words and never holds the thrown value
    expect(JSON.stringify(scheduler.log())).not.toContain('thrown');
  });

  it.each([
    [Number.NaN, 'returned NaN, not a progress from 0 to 1'],
    [-0.1, 'returned -0.1, not a progress from 0 to 1'],
    [1.5, 'returned 1.5, not a progress from 0 to 1'],
    ['0.5', 'returned "0.5", not a progress from 0 to 1'],
    [undefined, 'returned undefined, not a progress from 0 to 1'],
    [Promise.resolve(1), 'returned a promise; a step works synchronously until its deadline and returns a progress from 0 to 1'],
    [{ toString: () => { throw new Error('no'); } }, 'returned a value that cannot be read as text, not a progress from 0 to 1'],
  ])('fails a job whose step returns badly (%#)', (result, words) => {
    const { frames, scheduler } = setup();
    const job = scheduler.startJob(owner().signal, () => result as number, { priority: 'draw' });
    frames.runSlice();
    expect(job.end()).toMatchObject({ outcome: 'failed', words: `job 1 failed: its step ${words}.` });
    expect(job.end()).not.toHaveProperty('thrown');
  });
});

describe('every job ends exactly once', () => {
  it('settles `ended` once, never changes `end()`, and does nothing on a late abort', async () => {
    const { frames, scheduler, work } = setup();
    const controller = owner();
    const job = scheduler.startJob(controller.signal, work('a', 1), { priority: 'selection' });
    frames.runSlice();
    const end = job.end();
    controller.abort();
    expect(job.end()).toBe(end);
    expect(await job.ended).toBe(end);
    expect(Object.isFrozen(end)).toBe(true);
    expect(kinds(scheduler)).toEqual(['start', 'progress', 'end']);
    expect(scheduler.log().entries.map((entry) => entry.words)).toEqual(['job 1 started at selection priority.', 'job 1 is at 100%.', 'job 1 is done.']);
    expect(job.progress()).toBe(1);
    expect(frames.armed()).toBe(0);
  });

  it('says a progress rounded down, so a job is never at 100% before it is done', () => {
    const { frames, scheduler } = setup();
    scheduler.startJob(owner().signal, () => 0.999, { priority: 'draw' });
    frames.runSlice();
    expect(scheduler.log().entries[1]?.words).toBe('job 1 is at 99%.');
  });
});

describe('ports that break their laws', () => {
  it('fails every waiting job, in words, when the frame source throws on a request', () => {
    const frames: FrameSource = { name: 'broken', now: () => 0, request: () => { throw new Error('no frames'); } };
    const scheduler = createScheduler({ frames });
    const job = scheduler.startJob(owner().signal, () => 1, { priority: 'draw' });
    expect(job.end()?.words).toBe('job 1 failed: the frame source "broken" threw "no frames" when asked for a slice.');
    expect(scheduler.pending()).toBe(0);
  });

  it('fails every waiting job when the source runs a slice inside its own request', () => {
    const frames: FrameSource = { name: 'eager', now: () => 0, request: (run) => { run(Infinity); return () => undefined; } };
    const scheduler = createScheduler({ frames });
    const job = scheduler.startJob(owner().signal, () => 1, { priority: 'draw' });
    expect(job.end()?.words).toBe('job 1 failed: the frame source "eager" ran a slice inside its own request, so the order of turns cannot be kept.');
  });

  it('ignores a run that was cancelled or already ran, and says so', () => {
    const runs: ((deadline: number) => void)[] = [];
    const frames: FrameSource = { name: 'echo', now: () => 0, request: (run) => { runs.push(run); return () => undefined; } };
    const scheduler = createScheduler({ frames });
    let steps = 0;
    scheduler.startJob(owner().signal, () => { steps += 1; return 0.5; }, { priority: 'draw' });
    runs[0]?.(Infinity);
    runs[0]?.(Infinity);
    expect(steps).toBe(1);
    expect(ports(scheduler)).toEqual(['the frame source "echo" ran a slice that was cancelled or had already run; it was ignored.']);
  });

  it('says a source that gives no cancel, and still runs the job', () => {
    const runs: ((deadline: number) => void)[] = [];
    const frames = { name: 'loose', now: () => 0, request: (run: (deadline: number) => void) => { runs.push(run); return undefined; } } as unknown as FrameSource;
    const scheduler = createScheduler({ frames });
    const controller = owner();
    const job = scheduler.startJob(controller.signal, () => 1, { priority: 'draw' });
    expect(ports(scheduler)).toEqual(['the frame source "loose" gave no cancel for its slice; the slice cannot be called off.']);
    controller.abort();
    expect(job.end()?.outcome).toBe('cancelled');
  });

  it('says a cancel that throws, and goes on', () => {
    const frames: FrameSource = { name: 'stubborn', now: () => 0, request: () => () => { throw new Error('stuck'); } };
    const scheduler = createScheduler({ frames });
    const controller = owner();
    scheduler.startJob(controller.signal, () => 1, { priority: 'draw' });
    controller.abort();
    expect(ports(scheduler)).toEqual(['the frame source "stubborn" threw "stuck" when a slice was cancelled; nothing was waiting on it.']);
  });

  it('takes the source deadline as no deadline when it is not a time, and says so', () => {
    const frames = manual();
    const scheduler = createScheduler({ frames, budget: fixed(5) });
    const seen: number[] = [];
    scheduler.startJob(owner().signal, (deadline) => { seen.push(deadline); return 1; }, { priority: 'draw' });
    frames.runSlice(Number.NaN);
    expect(seen).toEqual([5]);
    expect(ports(scheduler)).toEqual(['the frame source "manual" gave the deadline NaN, not a time; the budget alone set this slice\'s.']);
  });

  it.each([
    [{ name: 'zero', next: () => 0, observe: () => undefined }, 'the budget "zero" answered 0, not a finite number of milliseconds above 0; this slice took the default 8 ms.'],
    [{ name: 'endless', next: () => Infinity, observe: () => undefined }, 'the budget "endless" answered Infinity, not a finite number of milliseconds above 0; this slice took the default 8 ms.'],
    [{ name: 'angry', next: () => { throw new Error('no'); }, observe: () => undefined }, 'the budget "angry" threw "no"; this slice took the default 8 ms.'],
  ])('gives a slice the default budget when the budget answers badly (%#)', (budget, words) => {
    const frames = manual();
    const scheduler = createScheduler({ frames, budget: budget as BudgetRule });
    const seen: number[] = [];
    scheduler.startJob(owner().signal, (deadline) => { seen.push(deadline); return 1; }, { priority: 'draw' });
    frames.runSlice();
    expect(seen).toEqual([8]);
    expect(ports(scheduler)).toEqual([words]);
  });

  it('says a budget whose observe throws, and keeps going', () => {
    const frames = manual();
    const scheduler = createScheduler({ frames, budget: { name: 'deaf', next: () => 8, observe: () => { throw new Error('no'); } } });
    const job = scheduler.startJob(owner().signal, () => 1, { priority: 'draw' });
    frames.runSlice();
    expect(job.end()?.outcome).toBe('done');
    expect(ports(scheduler)).toEqual(['the budget "deaf" threw "no" when told how a slice went; it keeps what it had.']);
  });

  it('tells the budget each slice, with the interval only between back-to-back slices', () => {
    const frames = manual();
    const observed: unknown[] = [];
    const scheduler = createScheduler({ frames, budget: { name: 'spy', next: () => 8, observe: (timing) => observed.push(timing) } });
    let steps = 0;
    scheduler.startJob(owner().signal, () => { frames.advance(3); steps += 1; return steps / 2; }, { priority: 'draw' });
    frames.runSlice();
    frames.advance(10);
    frames.runSlice();
    frames.advance(50);
    scheduler.startJob(owner().signal, () => 1, { priority: 'draw' });
    frames.runSlice();
    expect(observed).toEqual([{ budget: 8, used: 3 }, { budget: 8, used: 3, interval: 13 }, { budget: 8, used: 0 }]);
  });
});

describe('bad arguments are refused at the call, in words', () => {
  const { scheduler } = setup();
  it.each([
    [() => scheduler.startJob({} as AbortSignal, () => 1, { priority: 'draw' }), 'a job needs an owner: an AbortSignal that cancels it.'],
    [() => scheduler.startJob(null as unknown as AbortSignal, () => 1, { priority: 'draw' }), 'a job needs an owner: an AbortSignal that cancels it.'],
    [() => scheduler.startJob(owner().signal, 1 as unknown as () => number, { priority: 'draw' }), 'a job needs a step: a function of a deadline that returns a progress from 0 to 1.'],
    [() => scheduler.startJob(owner().signal, () => 1, { priority: 'urgent' as JobPriority }), "a job's priority is one of hover, selection, draw; it was urgent."],
    [() => scheduler.startJob(owner().signal, () => 1, undefined as unknown as { priority: JobPriority }), "a job's priority is one of hover, selection, draw; it was undefined."],
    [() => scheduler.startJob(owner().signal, () => 1, { priority: 'draw', key: 3 as unknown as string }), "a job's key names its layer as a string; it was 3."],
    [() => createScheduler({ frames: { name: 'x' } as FrameSource }), 'a frame source has a name (a string), now() and request(run); this one does not.'],
    [() => createScheduler({ frames: null as unknown as FrameSource }), 'a frame source has a name (a string), now() and request(run); this one does not.'],
    [() => createScheduler({ budget: { name: 'x' } as BudgetRule }), 'a budget rule has a name (a string), next() and observe(timing); this one does not.'],
    [() => createScheduler({ budget: null as unknown as BudgetRule }), 'a budget rule has a name (a string), next() and observe(timing); this one does not.'],
  ])('refuses (%#)', (call, words) => {
    expect(call).toThrow(words);
  });
});

describe('no frame source given', () => {
  it('runs on animation frames where the host has them', () => {
    const frames: (() => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    const scheduler = createScheduler();
    const job = scheduler.startJob(owner().signal, () => 1, { priority: 'draw' });
    expect(frames).toHaveLength(1);
    frames[0]?.();
    expect(job.end()?.outcome).toBe('done');
  });

  it('runs on a plain timer where it has none', async () => {
    vi.stubGlobal('requestAnimationFrame', undefined);
    const scheduler = createScheduler();
    const job = scheduler.startJob(owner().signal, () => 1, { priority: 'draw' });
    expect((await job.ended).outcome).toBe('done');
  });
});
