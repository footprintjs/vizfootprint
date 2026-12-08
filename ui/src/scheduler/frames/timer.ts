import type { FrameSource } from '../types.js';
import { defaultClock, hostFunction, missing, once, type ClockOption } from './host.js';

export interface TimerOptions extends ClockOption {
  /** Milliseconds between slices. Default 0: the next turn of the host's task queue. */
  readonly delay?: number;
}

/**
 * A slice per plain timer (`setTimeout`), for a host with no frames: Node, a
 * worker, a test with a fake clock. It sets no deadline of its own
 * (`Infinity`); the budget decides.
 */
export function timer(options: TimerOptions = {}): FrameSource {
  const set = hostFunction<(callback: () => void, delay: number) => unknown>('setTimeout');
  const clear = hostFunction<(handle: unknown) => void>('clearTimeout');
  if (set === undefined || clear === undefined) throw missing('timer', 'setTimeout and clearTimeout', 'manual() or a frame source of its own');
  const delay = options.delay ?? 0;
  if (typeof delay !== 'number' || !Number.isFinite(delay) || delay < 0) throw new RangeError(`a timer's delay must be a finite number of milliseconds from 0; it was ${String(delay)}.`);
  return Object.freeze({
    name: 'timer',
    now: options.now ?? defaultClock(),
    request(run: (deadline: number) => void) {
      let handle: unknown;
      const turn = once(() => clear(handle));
      handle = set(() => {
        if (turn.ran()) run(Infinity);
      }, delay);
      return turn.cancel;
    },
  });
}
