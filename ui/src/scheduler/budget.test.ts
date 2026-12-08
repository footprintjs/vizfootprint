/**
 * The budget rules.
 *
 * | case                                   | answer                                                              |
 * |----------------------------------------|---------------------------------------------------------------------|
 * | `fixed()`                              | `FRAME_BUDGET_MS` (8 ms) every slice, whatever it is told            |
 * | `fixed(ms)` not a finite number > 0    | a RangeError sentence                                                |
 * | `adaptive()` after a slice that fitted | grows by `ADAPTIVE_GROW_MS`, never above the ceiling                 |
 * | a slice past its budget                | halves, never below the floor                                        |
 * | a frame that ran long (> 1.5 frames)   | halves, even when the slice fitted                                   |
 * | ordinary frame jitter                  | not long: it grows                                                   |
 * | bad options                            | a RangeError sentence                                                |
 */
import { describe, expect, it } from 'vitest';
import { ADAPTIVE_CEILING_MS, ADAPTIVE_FLOOR_MS, ADAPTIVE_GROW_MS, FRAME_BUDGET_MS, FRAME_MS, LONG_FRAME_FACTOR, adaptive, fixed } from './index.js';

describe('fixed', () => {
  it('gives every slice the default budget, whatever it is told', () => {
    const rule = fixed();
    rule.observe({ budget: 8, used: 50, interval: 100 });
    expect(rule.next()).toBe(FRAME_BUDGET_MS);
    expect(FRAME_BUDGET_MS).toBe(8);
    expect(rule.name).toBe('fixed 8 ms');
    expect(fixed(4).next()).toBe(4);
  });

  it.each([0, -1, Number.NaN, Infinity, '8'])('refuses %s', (ms) => {
    expect(() => fixed(ms as number)).toThrow(`a fixed budget must be a finite number of milliseconds above 0; it was ${String(ms)}.`);
  });
});

describe('adaptive', () => {
  it('grows by a step after each slice that fitted, up to its ceiling', () => {
    const rule = adaptive();
    expect(rule.next()).toBe(FRAME_BUDGET_MS);
    rule.observe({ budget: 8, used: 5, interval: FRAME_MS });
    expect(rule.next()).toBe(FRAME_BUDGET_MS + ADAPTIVE_GROW_MS);
    for (let i = 0; i < 20; i += 1) rule.observe({ budget: rule.next(), used: 1 });
    expect(rule.next()).toBe(ADAPTIVE_CEILING_MS);
  });

  it('halves after a slice past its budget, down to its floor', () => {
    const rule = adaptive();
    rule.observe({ budget: 8, used: 9 });
    expect(rule.next()).toBe(4);
    for (let i = 0; i < 5; i += 1) rule.observe({ budget: rule.next(), used: 20 });
    expect(rule.next()).toBe(ADAPTIVE_FLOOR_MS);
  });

  it('halves after a frame that ran long, and takes ordinary jitter as fitting', () => {
    const rule = adaptive({ start: 8 });
    rule.observe({ budget: 8, used: 2, interval: FRAME_MS * LONG_FRAME_FACTOR + 0.1 });
    expect(rule.next()).toBe(4);
    rule.observe({ budget: 4, used: 2, interval: FRAME_MS * LONG_FRAME_FACTOR });
    expect(rule.next()).toBe(5);
  });

  it('takes its own floor, ceiling, start and frame', () => {
    const rule = adaptive({ start: 3, floor: 1, ceiling: 4, frame: 1000 / 30 });
    rule.observe({ budget: 3, used: 1, interval: 40 });
    expect(rule.next()).toBe(4);
    rule.observe({ budget: 4, used: 1, interval: 60 });
    expect(rule.next()).toBe(2);
    expect(rule.name).toBe('adaptive');
  });

  it.each([
    [{ floor: 0 }, 'an adaptive floor must be a finite number of milliseconds above 0; it was 0.'],
    [{ ceiling: Number.NaN }, 'an adaptive ceiling must be a finite number of milliseconds above 0; it was NaN.'],
    [{ start: -1 }, 'an adaptive start must be a finite number of milliseconds above 0; it was -1.'],
    [{ frame: Infinity }, 'an adaptive frame must be a finite number of milliseconds above 0; it was Infinity.'],
    [{ floor: 5, ceiling: 4, start: 4 }, 'an adaptive floor (5 ms) must not be above its ceiling (4 ms).'],
    [{ start: 20 }, 'an adaptive start (20 ms) must lie from its floor (2 ms) to its ceiling (12 ms).'],
    [{ start: 1 }, 'an adaptive start (1 ms) must lie from its floor (2 ms) to its ceiling (12 ms).'],
  ])('refuses %j', (options, words) => {
    expect(() => adaptive(options)).toThrow(words);
  });
});
