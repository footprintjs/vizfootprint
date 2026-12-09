/**
 * MOTION, TIMED BY A CLOCK AND DRAWN ON FRAMES. A move is a function of time,
 * not of frames counted: each frame reads the frame source's clock and draws
 * where the arrow is at that moment, so a slow frame skips ahead and the move
 * takes its time whatever the frame rate. The frame source is injectable (the
 * frame scheduler's pattern), so a test turns frames by hand with no browser.
 *
 * The easing is D3's default for a transition, `d3.easeCubicInOut`.
 */
import type { FrameSource, Speed } from './types.js';

/** Every speed, slowest first. */
export const SPEEDS: readonly Speed[] = ['slow', 'normal', 'fast', 'instant'];

/** Milliseconds per speed: the glide to the place, the drag across a range, the rest on a spot before the press. `instant` has no motion. */
export const TIMES: Readonly<Record<Speed, { readonly glide: number; readonly drag: number; readonly hold: number }>> = {
  slow: { glide: 1600, drag: 1600, hold: 500 },
  normal: { glide: 650, drag: 700, hold: 200 },
  fast: { glide: 300, drag: 350, hold: 100 },
  instant: { glide: 0, drag: 0, hold: 0 },
};

/** Cubic in-out over [0, 1], as `d3.easeCubicInOut`. */
export const easeCubicInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** A move under way: `done` settles true when it arrived, false when it was cancelled first, and rejects with the very error a host call threw on a frame. */
export interface Motion {
  readonly done: Promise<boolean>;
  cancel(): void;
}

/**
 * Run `step` on every frame for `ms` milliseconds by the frame source's clock,
 * with the eased share of the move done (0 to 1). The last frame is always
 * `step(1)`. A cancel stops it at once: no frame asked for before it draws,
 * even from a frame source that runs a frame whose request was cancelled.
 *
 * EVERY CALL INTO THE HOST MAY END THE MOVE: the clock (`now`), the request,
 * and `step` (which draws). After each, the move asks whether it is still
 * going (not cancelled, and `alive()`, the act's own liveness) before it calls
 * anything more; when it is not, it stops there. A call that throws ends the
 * move: its frame is let go and `done` rejects with that error, so a throw on
 * a frame never escapes into the frame source.
 */
export function animate(frames: FrameSource, ms: number, step: (share: number) => void, alive: () => boolean = () => true): Motion {
  let cancelFrame: (() => void) | undefined;
  let resolve!: (arrived: boolean) => void;
  let reject!: (error: unknown) => void;
  const done = new Promise<boolean>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  let live = true;
  /** Stop here: the frame asked for is let go and `done` settles (false, or the error), once. */
  const halt = (error?: { readonly thrown: unknown }): void => {
    if (!live) return;
    live = false;
    const cancel = cancelFrame;
    cancelFrame = undefined;
    try {
      cancel?.();
    } finally {
      if (error === undefined) resolve(false);
      else reject(error.thrown);
    }
  };
  /** Still going? A move whose act ended stops here. */
  const going = (): boolean => {
    if (live && !alive()) halt();
    return live;
  };
  /** A call into the host; a throw ends the move with that error (a throw while letting the frame go is the second, and the first wins). */
  const guarded = (call: () => void): void => {
    try {
      call();
    } catch (thrown) {
      try {
        halt({ thrown });
      } catch {
        // the first error wins
      }
    }
  };
  let start = 0;
  const frame = (): void =>
    guarded(() => {
      // a cancelled move draws nothing, whatever the frame source does with the cancel
      if (!going()) return;
      cancelFrame = undefined;
      const now = frames.now();
      // the clock is the host's: reading it may have ended the move
      if (!going()) return;
      const t = ms > 0 ? Math.min(1, (now - start) / ms) : 1;
      step(easeCubicInOut(t));
      // the step itself may have ended the move: then no next frame is asked for
      if (!going()) return;
      if (t < 1) {
        cancelFrame = frames.request(frame);
        going();
      } else {
        live = false;
        resolve(true);
      }
    });
  guarded(() => {
    start = frames.now();
    if (!going()) return;
    cancelFrame = frames.request(frame);
    // the request may have ended the move: then the frame it asked for is let go
    going();
  });
  return { done, cancel: () => halt() };
}

/** The host's animation frames on `performance.now`, or `null` where it has none. Each global is asked by `typeof`, never assumed. */
export function hostFrames(): FrameSource | null {
  const host = globalThis as { requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown; performance?: { now?: unknown } };
  const { requestAnimationFrame: request, cancelAnimationFrame: cancel, performance } = host;
  if (typeof request !== 'function' || typeof cancel !== 'function') return null;
  const now = typeof performance?.now === 'function' ? () => (performance.now as () => number).call(performance) : () => Date.now();
  return {
    now,
    request(run) {
      const handle = (request as (callback: () => void) => number).call(globalThis, () => run(Infinity));
      return () => (cancel as (handle: number) => void).call(globalThis, handle);
    },
  };
}

/** Whether the host's person asked for reduced motion: `(prefers-reduced-motion: reduce)`; false where the host cannot say. */
export function hostReducedMotion(): boolean {
  const matchMedia = (globalThis as { matchMedia?: unknown }).matchMedia;
  return typeof matchMedia === 'function' && (matchMedia as (query: string) => { matches?: boolean }).call(globalThis, '(prefers-reduced-motion: reduce)').matches === true;
}
