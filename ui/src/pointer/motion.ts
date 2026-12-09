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

/** A move under way: `done` settles true when it arrived, false when it was cancelled first. */
export interface Motion {
  readonly done: Promise<boolean>;
  cancel(): void;
}

/**
 * Run `step` on every frame for `ms` milliseconds by the frame source's clock,
 * with the eased share of the move done (0 to 1). The last frame is always
 * `step(1)`. A cancel stops it at once: no frame asked for before it draws,
 * even from a frame source that runs a frame whose request was cancelled.
 */
export function animate(frames: FrameSource, ms: number, step: (share: number) => void): Motion {
  const start = frames.now();
  let cancelFrame: (() => void) | undefined;
  let settle!: (arrived: boolean) => void;
  const done = new Promise<boolean>((resolve) => (settle = resolve));
  let live = true;
  const frame = (): void => {
    // a cancelled move draws nothing, whatever the frame source does with the cancel
    if (!live) return;
    cancelFrame = undefined;
    const t = ms > 0 ? Math.min(1, (frames.now() - start) / ms) : 1;
    step(easeCubicInOut(t));
    // the step itself may have cancelled the move: then no next frame is asked for
    if (!live) return;
    if (t < 1) cancelFrame = frames.request(frame);
    else {
      live = false;
      settle(true);
    }
  };
  cancelFrame = frames.request(frame);
  return {
    done,
    cancel() {
      if (!live) return;
      live = false;
      cancelFrame?.();
      settle(false);
    },
  };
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
