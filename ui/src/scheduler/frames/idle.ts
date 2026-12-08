import type { FrameSource } from '../types.js';
import { defaultClock, hostFunction, missing, once, type ClockOption } from './host.js';

/**
 * The longest an idle slice waits: 100 ms. A page that is never idle (a video,
 * a busy feed) still gets a slice that often, so a draw is never starved; 100
 * ms is the response time a reader still feels as immediate (the RAIL model).
 */
export const IDLE_TIMEOUT_MS = 100;

export interface IdleOptions extends ClockOption {
  /** Default `IDLE_TIMEOUT_MS`. */
  readonly timeout?: number;
}

interface IdleDeadline {
  timeRemaining(): number;
}

/**
 * A slice when the browser is idle (`requestIdleCallback`). Its deadline is
 * the idle time the browser says is left; a slice the browser forced after
 * the timeout has none left, so it sets no deadline of its own (`Infinity`)
 * and the budget decides.
 */
export function idle(options: IdleOptions = {}): FrameSource {
  const request = hostFunction<(callback: (deadline: IdleDeadline) => void, options: { timeout: number }) => number>('requestIdleCallback');
  const cancel = hostFunction<(handle: number) => void>('cancelIdleCallback');
  if (request === undefined || cancel === undefined) throw missing('idle', 'requestIdleCallback and cancelIdleCallback', 'animationFrame() or timer()');
  const timeout = options.timeout ?? IDLE_TIMEOUT_MS;
  if (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout <= 0) throw new RangeError(`an idle timeout must be a finite number of milliseconds above 0; it was ${String(timeout)}.`);
  const now = options.now ?? defaultClock();
  return Object.freeze({
    name: 'idle',
    now,
    request(run: (deadline: number) => void, fail?: (reason: unknown) => void) {
      let handle = 0;
      const turn = once(() => cancel(handle));
      handle = request((deadline) => {
        if (!turn.ran()) return;
        let left: number;
        try {
          left = deadline.timeRemaining();
        } catch (thrown) {
          // a host idle deadline that cannot say what is left loses the slice: the scheduler is told; with no one to tell, it is left loud
          if (fail === undefined) throw thrown;
          fail(thrown);
          return;
        }
        run(Number.isFinite(left) && left > 0 ? now() + left : Infinity);
      }, { timeout });
      return turn.cancel;
    },
  });
}
