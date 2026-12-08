import type { FrameSource } from '../types.js';

/** A frame source a test turns by hand, with a clock of its own. */
export interface ManualFrames extends FrameSource {
  /** Moves the clock on. A step that "works" calls this to spend its time. */
  advance(ms: number): void;
  /** Runs the oldest slice asked for, with this deadline (default `Infinity`). Says whether one ran. */
  runSlice(deadline?: number): boolean;
  /** How many slices are asked for and not yet run or cancelled. */
  armed(): number;
}

export interface ManualOptions {
  /** The clock's first reading. Default 0. */
  readonly start?: number;
}

/** A frame source for tests: nothing runs until the test calls `runSlice`, and time moves only by `advance`. */
export function manual(options: ManualOptions = {}): ManualFrames {
  let clock = options.start ?? 0;
  if (typeof clock !== 'number' || !Number.isFinite(clock)) throw new RangeError(`a manual clock's start must be a finite number; it was ${String(clock)}.`);
  const queue: { run: (deadline: number) => void }[] = [];
  return Object.freeze({
    name: 'manual',
    now: () => clock,
    request(run: (deadline: number) => void) {
      const entry = { run };
      queue.push(entry);
      return () => {
        const at = queue.indexOf(entry);
        if (at >= 0) queue.splice(at, 1);
      };
    },
    advance(ms: number) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) throw new RangeError(`a manual clock moves on by a finite number of milliseconds from 0; it was ${String(ms)}.`);
      clock += ms;
    },
    runSlice(deadline: number = Infinity) {
      const entry = queue.shift();
      if (entry === undefined) return false;
      entry.run(deadline);
      return true;
    },
    armed: () => queue.length,
  });
}
