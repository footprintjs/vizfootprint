/**
 * The scheduler a sliced draw runs on, and how it is loaded (`drawScheduler.ts`).
 *
 * | case                                         | answer                                                    |
 * |----------------------------------------------|-----------------------------------------------------------|
 * | a page that never draws in slices            | the scheduler is never asked for                          |
 * | the first ask                                | loads the frame scheduler by `import()` and makes one     |
 * | every later ask                              | the same one                                              |
 * | the frame scheduler against the port         | it fits `DrawScheduler`: a draw job runs to `done`        |
 * | a load that fails                            | the ask rejects, is not kept, and the next ask loads again |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createScheduler, manual } from '../../scheduler/index.js';
import type { DrawScheduler } from './drawScheduler.js';

afterEach(() => {
  vi.doUnmock('../../scheduler/index.js');
  vi.resetModules();
});

describe('sharedScheduler', () => {
  it('is not asked for until a chart needs it, then is one scheduler for the page', async () => {
    vi.resetModules();
    const { schedulerAsked, sharedScheduler } = await import('./drawScheduler.js');
    expect(schedulerAsked()).toBe(false);
    const first = sharedScheduler();
    expect(schedulerAsked()).toBe(true);
    expect(sharedScheduler()).toBe(first);
    const scheduler = await first;
    expect(typeof scheduler.startJob).toBe('function');
    expect(await sharedScheduler()).toBe(scheduler);
  });

  it('does not keep a load that failed: the next ask loads again', async () => {
    vi.resetModules();
    let loads = 0;
    vi.doMock('../../scheduler/index.js', () => {
      loads += 1;
      if (loads === 1) throw new Error('the chunk is gone');
      return { createScheduler: () => ({ startJob: () => ({ ended: Promise.resolve({ outcome: 'done', words: 'done' }) }) }) };
    });
    const { schedulerAsked, sharedScheduler } = await import('./drawScheduler.js');
    await expect(sharedScheduler()).rejects.toThrow(/the chunk is gone|error when mocking a module/);
    expect(schedulerAsked()).toBe(false);
    // the same page asks again, as a later draw does, and the load is tried again
    expect(typeof (await sharedScheduler()).startJob).toBe('function');
    expect(loads).toBe(2);
    expect(schedulerAsked()).toBe(true);
  });
});

describe('the port', () => {
  it('is the frame scheduler\'s own startJob: a draw job runs in slices to done', async () => {
    const frames = manual();
    const scheduler: DrawScheduler = createScheduler({ frames });
    let steps = 0;
    const job = scheduler.startJob(new AbortController().signal, () => (++steps >= 2 ? 1 : 0.5), { priority: 'draw', key: 'marks of chart 1' });
    while (frames.runSlice()) { /* every slice asked for */ }
    expect(await job.ended).toMatchObject({ outcome: 'done' });
    expect(steps).toBe(2);
  });
});
