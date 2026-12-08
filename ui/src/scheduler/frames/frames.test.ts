/**
 * The frame source adapters, each on a stubbed host global (`vi.stubGlobal`):
 * no adapter names `window`, so a stub on `globalThis` is the host they see.
 *
 * | adapter          | asks for                                         | deadline handed to the slice                 | cancel                       |
 * |------------------|--------------------------------------------------|----------------------------------------------|------------------------------|
 * | `animationFrame` | requestAnimationFrame / cancelAnimationFrame     | `Infinity` (the budget decides)              | cancelAnimationFrame, once   |
 * | `timer`          | setTimeout / clearTimeout, a delay from 0        | `Infinity`                                   | clearTimeout, once           |
 * | `idle`           | requestIdleCallback / cancelIdleCallback, timeout | clock + the idle time left; `Infinity` if none | cancelIdleCallback, once     |
 * |                  | a `timeRemaining()` that throws                  | the slice is lost: `fail(thrown)`, so the scheduler fails the waiting jobs in words; with no `fail`, it is thrown |
 * | `postTask`       | scheduler.postTask + AbortController, else yield | `Infinity`                                   | the task's signal; a yield runs nothing |
 * |                  | a rejection the abort did not cause              | the slice is lost: `fail(reason)`, the waiting jobs fail in words; with no `fail`, an unhandled rejection |
 * | `manual`         | nothing: the test turns it and moves its clock   | what the test passes (default `Infinity`)    | takes it off the queue       |
 *
 * Each refuses, in a sentence at creation, a host that lacks what it needs
 * and an option out of range; and a host callback that comes after a cancel
 * (a stub that ignores it) runs nothing.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { animationFrame, createScheduler, idle, manual, postTask, timer } from '../index.js';
import { defaultClock } from './host.js';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** A stubbed callback host: callbacks queue by handle; `flush` runs them; `cancel` takes one off unless `deaf`. */
function stubHost(deaf = false) {
  const queue = new Map<number, (...args: never[]) => void>();
  let handle = 0;
  return {
    queue,
    request: vi.fn((callback: (...args: never[]) => void) => {
      handle += 1;
      queue.set(handle, callback);
      return handle;
    }),
    cancel: vi.fn((id: number) => {
      if (!deaf) queue.delete(id);
    }),
    flush(...args: unknown[]) {
      const now = [...queue.values()];
      queue.clear();
      for (const callback of now) (callback as (...a: unknown[]) => void)(...args);
    },
  };
}

describe('animationFrame', () => {
  it('runs a slice on the next frame, with no deadline of its own', () => {
    const host = stubHost();
    vi.stubGlobal('requestAnimationFrame', host.request);
    vi.stubGlobal('cancelAnimationFrame', host.cancel);
    const frames = animationFrame({ now: () => 42 });
    const run = vi.fn();
    frames.request(run);
    expect(run).not.toHaveBeenCalled();
    host.flush(16);
    expect(run).toHaveBeenCalledWith(Infinity);
    expect(frames.name).toBe('animationFrame');
    expect(frames.now()).toBe(42);
  });

  it('cancels once, and a frame that comes after the cancel runs nothing', () => {
    const host = stubHost(true);
    vi.stubGlobal('requestAnimationFrame', host.request);
    vi.stubGlobal('cancelAnimationFrame', host.cancel);
    const frames = animationFrame();
    const run = vi.fn();
    const cancel = frames.request(run);
    cancel();
    cancel();
    host.flush();
    expect(run).not.toHaveBeenCalled();
    expect(host.cancel).toHaveBeenCalledTimes(1);
  });

  it('does nothing when cancelled after its slice ran', () => {
    const host = stubHost();
    vi.stubGlobal('requestAnimationFrame', host.request);
    vi.stubGlobal('cancelAnimationFrame', host.cancel);
    const cancel = animationFrame().request(() => undefined);
    host.flush();
    cancel();
    expect(host.cancel).not.toHaveBeenCalled();
  });

  it('refuses a host with no animation frames, in a sentence', () => {
    vi.stubGlobal('requestAnimationFrame', undefined);
    expect(() => animationFrame()).toThrow('animationFrame needs requestAnimationFrame and cancelAnimationFrame, which this host does not have; use timer() here.');
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', 'no');
    expect(() => animationFrame()).toThrow(TypeError);
  });
});

describe('timer', () => {
  it('runs a slice after its delay, with no deadline of its own', () => {
    vi.useFakeTimers();
    const frames = timer({ delay: 5 });
    const run = vi.fn();
    frames.request(run);
    vi.advanceTimersByTime(4);
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(run).toHaveBeenCalledWith(Infinity);
  });

  it('cancels once, and a timer that fires after the cancel runs nothing', () => {
    const host = stubHost(true);
    vi.stubGlobal('setTimeout', host.request);
    vi.stubGlobal('clearTimeout', host.cancel);
    const frames = timer();
    const run = vi.fn();
    const cancel = frames.request(run);
    expect(host.request).toHaveBeenCalledWith(expect.any(Function), 0);
    cancel();
    cancel();
    host.flush();
    expect(run).not.toHaveBeenCalled();
    expect(host.cancel).toHaveBeenCalledTimes(1);
  });

  it('refuses a host with no timers, and a delay out of range', () => {
    vi.stubGlobal('setTimeout', undefined);
    expect(() => timer()).toThrow('timer needs setTimeout and clearTimeout, which this host does not have; use manual() or a frame source of its own here.');
    vi.unstubAllGlobals();
    for (const delay of [-1, Number.NaN, Infinity, '1']) {
      expect(() => timer({ delay: delay as number })).toThrow(`a timer's delay must be a finite number of milliseconds from 0; it was ${String(delay)}.`);
    }
  });
});

describe('idle', () => {
  function idleHost(deaf = false) {
    const host = stubHost(deaf);
    vi.stubGlobal('requestIdleCallback', host.request);
    vi.stubGlobal('cancelIdleCallback', host.cancel);
    return host;
  }

  it('runs a slice when the browser is idle, until the idle time it says is left', () => {
    const host = idleHost();
    const frames = idle({ now: () => 100 });
    const run = vi.fn();
    frames.request(run);
    expect(host.request).toHaveBeenCalledWith(expect.any(Function), { timeout: 100 });
    host.flush({ timeRemaining: () => 12 });
    expect(run).toHaveBeenCalledWith(112);
  });

  it.each([0, Number.NaN, -3])('sets no deadline of its own when the idle time left is %s (a slice forced by the timeout)', (left) => {
    const host = idleHost();
    const run = vi.fn();
    idle({ now: () => 0, timeout: 50 }).request(run);
    expect(host.request).toHaveBeenCalledWith(expect.any(Function), { timeout: 50 });
    host.flush({ timeRemaining: () => left });
    expect(run).toHaveBeenCalledWith(Infinity);
  });

  it('cancels once, and an idle callback after the cancel runs nothing', () => {
    const host = idleHost(true);
    const run = vi.fn();
    const cancel = idle().request(run);
    cancel();
    cancel();
    host.flush({ timeRemaining: () => 10 });
    expect(run).not.toHaveBeenCalled();
    expect(host.cancel).toHaveBeenCalledTimes(1);
  });

  it('loses the slice when timeRemaining throws: the scheduler fails the waiting jobs in words', () => {
    const host = idleHost();
    const scheduler = createScheduler({ frames: idle() });
    const job = scheduler.startJob(new AbortController().signal, () => 1, { priority: 'draw' });
    host.flush({ timeRemaining: () => { throw new Error('no idea'); } });
    expect(job.end()?.words).toBe('job 1 failed: the frame source "idle" could not give a slice: "no idea".');
  });

  it('throws from its callback when timeRemaining throws and no one is told', () => {
    const host = idleHost();
    const run = vi.fn();
    idle().request(run);
    expect(() => host.flush({ timeRemaining: () => { throw new Error('no idea'); } })).toThrow('no idea');
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses a host with no idle callbacks, and a timeout out of range', () => {
    expect(() => idle()).toThrow('idle needs requestIdleCallback and cancelIdleCallback, which this host does not have; use animationFrame() or timer() here.');
    idleHost();
    for (const timeout of [0, Infinity]) expect(() => idle({ timeout })).toThrow(`an idle timeout must be a finite number of milliseconds above 0; it was ${timeout}.`);
  });
});

describe('postTask', () => {
  it('posts a slice as a task at the priority given, with no deadline of its own', async () => {
    const posted: { callback: () => void; options: { priority: string; signal: AbortSignal } }[] = [];
    vi.stubGlobal('scheduler', {
      postTask(callback: () => void, options: { priority: string; signal: AbortSignal }) {
        posted.push({ callback, options });
        return Promise.resolve();
      },
    });
    const run = vi.fn();
    postTask({ priority: 'background' }).request(run);
    expect(posted[0]?.options.priority).toBe('background');
    posted[0]?.callback();
    expect(run).toHaveBeenCalledWith(Infinity);
    postTask().request(run);
    expect(posted[1]?.options.priority).toBe('user-visible');
  });

  it('cancels by the task signal, swallows the rejection the abort causes, and runs nothing after it', async () => {
    let reject: (reason: unknown) => void = () => undefined;
    let callback: () => void = () => undefined;
    let signal: AbortSignal | undefined;
    vi.stubGlobal('scheduler', {
      postTask(given: () => void, options: { signal: AbortSignal }) {
        callback = given;
        signal = options.signal;
        return new Promise((_resolve, no) => {
          reject = no;
        });
      },
    });
    const run = vi.fn();
    const cancel = postTask().request(run);
    cancel();
    cancel();
    expect(signal?.aborted).toBe(true);
    reject(new DOMException('aborted', 'AbortError'));
    callback();
    await Promise.resolve();
    expect(run).not.toHaveBeenCalled();
  });

  it('loses the slice on a rejection that is not its own cancel: the scheduler fails the waiting jobs in words', async () => {
    vi.stubGlobal('scheduler', { postTask: () => Promise.reject(new Error('task failed')) });
    const scheduler = createScheduler({ frames: postTask() });
    const job = scheduler.startJob(new AbortController().signal, () => 1, { priority: 'draw' });
    expect((await job.ended).words).toBe('job 1 failed: the frame source "postTask" could not give a slice: "task failed".');
  });

  it('lets a rejection that is not its own cancel be seen when no one is told', async () => {
    const failure = new Error('task failed');
    vi.stubGlobal('scheduler', { postTask: () => Promise.reject(failure) });
    const seen = new Promise((resolve) => {
      const onRejection = (reason: unknown) => {
        process.off('unhandledRejection', onRejection);
        resolve(reason);
      };
      process.on('unhandledRejection', onRejection);
    });
    postTask().request(() => undefined);
    expect(await seen).toBe(failure);
  });

  it('resumes a yield as its slice where the host has only scheduler.yield; a cancelled one runs nothing', async () => {
    vi.stubGlobal('scheduler', { yield: () => Promise.resolve() });
    const frames = postTask();
    const run = vi.fn();
    frames.request(run);
    const skipped = vi.fn();
    const cancel = frames.request(skipped);
    cancel();
    cancel();
    await Promise.resolve();
    await Promise.resolve();
    expect(run).toHaveBeenCalledWith(Infinity);
    expect(skipped).not.toHaveBeenCalled();
  });

  it('takes the yield path when the host has postTask but no AbortController', () => {
    vi.stubGlobal('AbortController', undefined);
    vi.stubGlobal('scheduler', { postTask: () => Promise.resolve(), yield: () => Promise.resolve() });
    expect(postTask().name).toBe('postTask');
  });

  it('refuses a host with neither, and a priority it does not know', () => {
    vi.stubGlobal('scheduler', undefined);
    expect(() => postTask()).toThrow('postTask needs scheduler.postTask (with AbortController) or scheduler.yield, which this host does not have; use animationFrame() or timer() here.');
    vi.stubGlobal('scheduler', {});
    expect(() => postTask()).toThrow(TypeError);
    expect(() => postTask({ priority: 'now' as 'background' })).toThrow('a task priority is one of user-blocking, user-visible, background; it was now.');
  });
});

describe('manual', () => {
  it('runs nothing until turned, oldest request first, with the deadline the test gives', () => {
    const frames = manual({ start: 10 });
    const seen: string[] = [];
    frames.request((deadline) => seen.push(`a ${deadline}`));
    const cancel = frames.request((deadline) => seen.push(`b ${deadline}`));
    frames.request((deadline) => seen.push(`c ${deadline}`));
    expect(frames.armed()).toBe(3);
    cancel();
    cancel();
    expect(frames.runSlice()).toBe(true);
    expect(frames.runSlice(20)).toBe(true);
    expect(frames.runSlice()).toBe(false);
    expect(seen).toEqual(['a Infinity', 'c 20']);
    expect(frames.now()).toBe(10);
    frames.advance(2.5);
    expect(frames.now()).toBe(12.5);
  });

  it('refuses a clock that is not finite, and a move that is not forward', () => {
    expect(() => manual({ start: Number.NaN })).toThrow("a manual clock's start must be a finite number; it was NaN.");
    expect(() => manual().advance(-1)).toThrow('a manual clock moves on by a finite number of milliseconds from 0; it was -1.');
    expect(() => manual().advance(Infinity)).toThrow(RangeError);
  });
});

describe('the default clock', () => {
  it('reads performance.now where the host has it, else Date.now', () => {
    vi.stubGlobal('performance', { now: () => 7 });
    expect(defaultClock()()).toBe(7);
    vi.stubGlobal('performance', undefined);
    const before = Date.now();
    expect(defaultClock()()).toBeGreaterThanOrEqual(before);
  });
});
