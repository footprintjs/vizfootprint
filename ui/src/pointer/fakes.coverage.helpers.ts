/**
 * Test fakes for the pointer's ports: a stage that records what it is told
 * (and what is on it now), a `Where` that answers from a script, frames
 * turned by hand until nothing moves (or a source that ignores a cancel), and
 * a signal that counts who listens to it.
 */
import type { ScreenBox, ScreenPoint } from '../contract/locate.js';
import type { FrameSource, Placement, PointerStage, Spot, Where } from './types.js';

const pt = (p: ScreenPoint): string => `${p.x},${p.y}`;
const bx = (b: ScreenBox): string => `${b.left},${b.top},${b.width},${b.height}`;

/** What is on the stage now. */
export interface Drawn {
  arrow: ScreenPoint | null;
  label: string | null;
  band: ScreenBox | null;
  pressed: ScreenPoint | null;
  highlight: { readonly box: ScreenBox | null; readonly text: string } | null;
}

export interface RecordingStage extends PointerStage {
  readonly log: string[];
  readonly drawn: Drawn;
  /** Every point the arrow was drawn at, in order. */
  readonly path: ScreenPoint[];
  /** True when nothing is on the stage. */
  empty(): boolean;
}

/**
 * A stage that logs each call. A run of arrow (or band) frames is one line,
 * the last place it reached, so a log reads as the order of play.
 */
export function recordingStage(log: string[] = [], clock?: () => number): RecordingStage {
  const at = (): string => (clock === undefined ? '' : ` @${clock()}`);
  const drawn: Drawn = { arrow: null, label: null, band: null, pressed: null, highlight: null };
  const path: ScreenPoint[] = [];
  const collapse = (prefix: string, line: string): void => {
    if (log.at(-1)?.startsWith(prefix) === true) log[log.length - 1] = line;
    else log.push(line);
  };
  return {
    log,
    drawn,
    path,
    empty: () => Object.values(drawn).every((v) => v === null),
    arrow(p) {
      drawn.arrow = p;
      if (p !== null) path.push(p);
      collapse('arrow ', p === null ? 'arrow none' : `arrow ${pt(p)}`);
    },
    label(text) {
      drawn.label = text;
      log.push(`label ${text ?? 'none'}`);
    },
    band(b) {
      drawn.band = b;
      collapse('band ', b === null ? 'band none' : `band ${bx(b)}`);
    },
    press(p) {
      drawn.pressed = p;
      log.push(`press ${pt(p)}${at()}`);
    },
    highlight(b, text) {
      drawn.arrow = drawn.label = drawn.band = drawn.pressed = null;
      drawn.highlight = { box: b, text };
      log.push(`highlight ${b === null ? 'none' : bx(b)}: ${text}`);
    },
    clear() {
      drawn.arrow = drawn.label = drawn.band = drawn.pressed = drawn.highlight = null;
      log.push('clear');
    },
  };
}

/** A `Where` that logs each ask and answers from `answer`, given the ask. */
export function scriptedWhere(log: string[], answer: (ask: 'first' | 'again', placement: Placement) => Spot): Where {
  return (placement, ask) => {
    log.push(`where ${ask}`);
    return answer(ask, placement);
  };
}

/** Flush the microtasks a play awaits between its moves. */
export async function flush(times = 8): Promise<void> {
  for (let i = 0; i < times; i++) await Promise.resolve();
}

/** Frames a test turns by hand, on a clock that moves only by `advance` (the scheduler's `manual()` has the same shape; its folder may be reached only by `import()`). */
export interface HandFrames extends FrameSource {
  advance(ms: number): void;
  /** Runs the oldest frame asked for; says whether one ran. */
  runSlice(): boolean;
  /** How many frames are asked for and not yet run or cancelled. */
  armed(): number;
}

/** Hand frames; `deaf` ones ignore a cancel and run the frame anyway, as a careless frame source would. */
export function handFrames(deaf = false): HandFrames {
  let clock = 0;
  const queue: { readonly run: (deadline: number) => void }[] = [];
  return {
    now: () => clock,
    request(run) {
      const entry = { run };
      queue.push(entry);
      return () => {
        const at = queue.indexOf(entry);
        if (at >= 0 && !deaf) queue.splice(at, 1);
      };
    },
    advance: (ms) => void (clock += ms),
    runSlice() {
      const entry = queue.shift();
      entry?.run(Infinity);
      return entry !== undefined;
    },
    armed: () => queue.length,
  };
}

/** Turn frames, `step` ms apart, flushing between them, until no frame is asked for and nothing moves. */
export async function runFrames(source: HandFrames, step = 50, limit = 10_000): Promise<void> {
  for (let i = 0; i < limit; i++) {
    await flush();
    if (source.armed() === 0) {
      await flush();
      if (source.armed() === 0) return;
    }
    source.advance(step);
    source.runSlice();
  }
  throw new Error('frames never stopped');
}

/** A signal that counts its listeners: `abort()` calls each once (as `{ once: true }` asks) and drops it. */
export interface CountingSignal {
  readonly signal: AbortSignal;
  abort(): void;
  /** How many listeners are on it now. */
  listening(): number;
  /** How many were ever added. */
  added(): number;
}

export function countingSignal(): CountingSignal {
  const listeners = new Set<() => void>();
  let aborted = false;
  let added = 0;
  const signal = {
    get aborted() {
      return aborted;
    },
    addEventListener(_type: string, listener: () => void) {
      added += 1;
      listeners.add(listener);
    },
    removeEventListener(_type: string, listener: () => void) {
      listeners.delete(listener);
    },
  } as unknown as AbortSignal;
  return {
    signal,
    abort() {
      if (aborted) return;
      aborted = true;
      for (const listener of [...listeners]) {
        listeners.delete(listener);
        listener();
      }
    },
    listening: () => listeners.size,
    added: () => added,
  };
}
