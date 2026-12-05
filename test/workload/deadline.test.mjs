import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { workloadDeadline } from './deadline.mjs';

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }));
afterEach(() => vi.useRealTimers());

it.each([true, false])('uses the original 250 ms across calls (second call stalls: %s)', async stall => {
  const deadline = workloadDeadline(250);
  const starts = [];
  let finish;
  const step = i => deadline.run(() => {
    starts.push(i);
    if (i === 2 && stall) return new Promise(resolve => { finish = resolve; });
    return i;
  });
  try {
    await step(1);
    await vi.advanceTimersByTimeAsync(120);
    const second = step(2);
    if (stall) {
      const timedOut = expect(second).rejects.toThrow('250 ms deadline');
      await vi.advanceTimersByTimeAsync(130);
      await timedOut;
      finish(2);
      for (const i of [3, 4]) await expect(step(i)).rejects.toThrow('250 ms deadline');
      expect(starts).toEqual([1, 2]);
    } else {
      await second;
      await step(3);
      await step(4);
      expect(starts).toEqual([1, 2, 3, 4]);
    }
  } finally { deadline.dispose(); }
});

it('checks the clock at admission and on completion even before the timer gets a turn', async () => {
  const deadline = workloadDeadline(250);
  const now = performance.now();
  const later = vi.spyOn(performance, 'now').mockReturnValue(now);
  const next = vi.fn();
  try {
    await expect(deadline.run(() => { later.mockReturnValue(now + 251); return 'late'; }))
      .rejects.toThrow('250 ms deadline');
    await expect(deadline.run(next)).rejects.toThrow('250 ms deadline');
    expect(next).not.toHaveBeenCalled();
  } finally { later.mockRestore(); deadline.dispose(); }
});

it('keeps the first native operation error and prevents the following call', async () => {
  const deadline = workloadDeadline(250);
  const error = new Error('page closed');
  const next = vi.fn();
  try {
    await expect(deadline.run(() => { throw error; })).rejects.toBe(error);
    await expect(deadline.run(next)).rejects.toBe(error);
    expect(next).not.toHaveBeenCalled();
  } finally { deadline.dispose(); }
});
