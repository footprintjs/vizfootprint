/**
 * Motion: the easing, a move timed by the clock, a cancel, and the host's
 * frames and reduced-motion preference, each read by `typeof` from the global.
 *
 * | case                                  | answer                                                    |
 * |---------------------------------------|-----------------------------------------------------------|
 * | the easing                            | D3's cubic in-out: 0 → 0, ½ → ½, 1 → 1, symmetric          |
 * | a move of 200 ms on frames 50 ms apart | four frames, the last at share 1; `done` is true           |
 * | a slow frame                          | skips ahead by the clock: a 300 ms gap ends a 200 ms move   |
 * | a move of 0 ms                        | one frame at share 1                                       |
 * | a cancel                              | no frame asked for draws; `done` is false; twice is once     |
 * | a frame source that ignores a cancel  | the frame it runs anyway draws nothing                      |
 * | a step that cancels its own move      | no next frame is asked for                                 |
 * | the host's frames                     | `requestAnimationFrame` on `performance.now`, else `Date.now`; none = `null` |
 * | reduced motion                        | the media query's answer; false with no `matchMedia`        |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { handFrames } from './fakes.coverage.helpers.js';
import { animate, easeCubicInOut, hostFrames, hostReducedMotion, type Motion } from './motion.js';

afterEach(() => vi.unstubAllGlobals());

describe('the easing', () => {
  it('is cubic in-out, as d3.easeCubicInOut', () => {
    expect([0, 0.25, 0.5, 0.75, 1].map(easeCubicInOut)).toEqual([0, 0.0625, 0.5, 0.9375, 1]);
    for (const t of [0.1, 0.3, 0.45]) expect(easeCubicInOut(t) + easeCubicInOut(1 - t)).toBeCloseTo(1, 12);
  });
});

describe('animate', () => {
  it('steps on each frame by the clock and ends at share 1', async () => {
    const frames = handFrames();
    const shares: number[] = [];
    const motion = animate(frames, 200, (share) => shares.push(share));
    for (let i = 0; i < 4; i++) {
      frames.advance(50);
      frames.runSlice();
    }
    expect(shares).toEqual([0.0625, 0.5, 0.9375, 1]);
    expect(frames.armed()).toBe(0);
    expect(await motion.done).toBe(true);
  });

  it('a slow frame skips ahead: the move takes its time, not its frames', async () => {
    const frames = handFrames();
    const shares: number[] = [];
    const motion = animate(frames, 200, (share) => shares.push(share));
    frames.advance(300);
    frames.runSlice();
    expect(shares).toEqual([1]);
    expect(await motion.done).toBe(true);
  });

  it('a move of no time is one frame at its end', async () => {
    const frames = handFrames();
    const shares: number[] = [];
    const motion = animate(frames, 0, (share) => shares.push(share));
    frames.runSlice();
    expect(shares).toEqual([1]);
    expect(await motion.done).toBe(true);
  });

  it('a cancel ends it at once: no frame asked for draws, and done is false; a cancel after the end does nothing', async () => {
    const frames = handFrames();
    const shares: number[] = [];
    const motion = animate(frames, 200, (share) => shares.push(share));
    frames.advance(50);
    frames.runSlice();
    motion.cancel();
    motion.cancel();
    expect(frames.armed()).toBe(0);
    expect(await motion.done).toBe(false);
    expect(shares).toEqual([0.0625]);

    const ended = animate(frames, 0, () => undefined);
    frames.runSlice();
    ended.cancel();
    expect(await ended.done).toBe(true);
  });

  it('a frame source that ignores the cancel runs the frame anyway: it draws nothing and asks for none', async () => {
    const deaf = handFrames(true);
    const shares: number[] = [];
    const motion = animate(deaf, 200, (share) => shares.push(share));
    motion.cancel();
    expect(deaf.armed()).toBe(1);
    deaf.advance(50);
    deaf.runSlice();
    expect(shares).toEqual([]);
    expect(deaf.armed()).toBe(0);
    expect(await motion.done).toBe(false);
  });

  it('a step that cancels its own move asks for no next frame', async () => {
    const frames = handFrames();
    const shares: number[] = [];
    const motion: Motion = animate(frames, 200, (share) => {
      shares.push(share);
      motion.cancel();
    });
    frames.advance(50);
    frames.runSlice();
    expect(shares).toEqual([0.0625]);
    expect(frames.armed()).toBe(0);
    expect(await motion.done).toBe(false);
  });
});

describe('the host', () => {
  it('animation frames on performance.now; cancel cancels the frame asked for', () => {
    const asked: (() => void)[] = [];
    const cancelled: number[] = [];
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => asked.push(run));
    vi.stubGlobal('cancelAnimationFrame', (handle: number) => cancelled.push(handle));
    vi.stubGlobal('performance', { now: () => 42 });
    const frames = hostFrames()!;
    expect(frames.now()).toBe(42);
    const deadlines: number[] = [];
    const cancel = frames.request((deadline) => deadlines.push(deadline));
    asked[0]!();
    expect(deadlines).toEqual([Infinity]);
    cancel();
    expect(cancelled).toEqual([1]);
  });

  it('Date.now where the host has no performance clock; null with no animation frames', () => {
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
    vi.stubGlobal('performance', undefined);
    vi.spyOn(Date, 'now').mockReturnValue(7);
    expect(hostFrames()!.now()).toBe(7);
    vi.stubGlobal('cancelAnimationFrame', undefined);
    expect(hostFrames()).toBeNull();
    vi.stubGlobal('requestAnimationFrame', undefined);
    expect(hostFrames()).toBeNull();
    vi.restoreAllMocks();
  });

  it('reduced motion is the media query; a host with no matchMedia has asked for none', () => {
    const queries: string[] = [];
    vi.stubGlobal('matchMedia', (query: string) => (queries.push(query), { matches: true }));
    expect(hostReducedMotion()).toBe(true);
    expect(queries).toEqual(['(prefers-reduced-motion: reduce)']);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(hostReducedMotion()).toBe(false);
    vi.stubGlobal('matchMedia', () => ({}));
    expect(hostReducedMotion()).toBe(false);
    vi.stubGlobal('matchMedia', undefined);
    expect(hostReducedMotion()).toBe(false);
  });
});
