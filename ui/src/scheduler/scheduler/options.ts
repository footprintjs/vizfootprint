import type { JobPriority, JobStep, JobEnd, FrameSource, BudgetRule } from '../types.js';
import { hostFunction } from '../frames/host.js';
import { animationFrame } from '../frames/animationFrame.js';
import { timer } from '../frames/timer.js';
import { fixed } from '../budget.js';

/** The priorities, first to last. A slice steps jobs in this order. */
export const PRIORITIES: readonly JobPriority[] = Object.freeze(['hover', 'selection', 'draw']);

/**
 * How many slices a waiting job is passed over before the log says so: 60,
 * about one second of animation frames at 60 Hz. Priority is strict, so a
 * stream of hover jobs can starve a draw for as long as it lasts; a reader
 * should see that within a second, and one line a second (not one a frame)
 * keeps a long starvation from filling the log.
 */
export const WAITING_LINE_SLICES = 60;

/** One job, as the scheduler holds it. */
export interface JobRecord {
  readonly id: number;
  readonly priority: JobPriority;
  readonly rank: number;
  readonly key: string | undefined;
  readonly owner: AbortSignal;
  readonly onAbort: () => void;
  /** Its step, and the settle of `ended`: let go at the end, so a held handle keeps none of the step's data alive. */
  step: JobStep | undefined;
  settle: ((end: JobEnd) => void) | undefined;
  progress: number;
  overruns: number;
  /** The slice it was last stepped in: a job is stepped at most once a slice. */
  slice: number;
  /** The slice count when it was last stepped, or when it started: how long it has waited. */
  since: number;
  end: JobEnd | undefined;
}

/** The frame source's clock broke its law (it threw, or read no finite time): no deadline can be kept. */
export class ClockFault {
  constructor(readonly words: string) {}
}

export const isAbortSignal = (owner: unknown): owner is AbortSignal =>
  typeof owner === 'object' &&
  owner !== null &&
  typeof (owner as AbortSignal).aborted === 'boolean' &&
  typeof (owner as AbortSignal).addEventListener === 'function' &&
  typeof (owner as AbortSignal).removeEventListener === 'function';

export const isBudget = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** The frame source a scheduler gets when none is given: animation frames in a browser, a plain timer elsewhere. */
function defaultFrames(): FrameSource {
  return hostFunction('requestAnimationFrame') !== undefined && hostFunction('cancelAnimationFrame') !== undefined ? animationFrame() : timer();
}

export function readFrames(frames: FrameSource | undefined): FrameSource {
  if (frames === undefined) return defaultFrames();
  if (typeof frames !== 'object' || frames === null || typeof frames.name !== 'string' || typeof frames.now !== 'function' || typeof frames.request !== 'function') {
    throw new TypeError('a frame source has a name (a string), now() and request(run); this one does not.');
  }
  return frames;
}

export function readBudget(budget: BudgetRule | undefined): BudgetRule {
  if (budget === undefined) return fixed();
  if (typeof budget !== 'object' || budget === null || typeof budget.name !== 'string' || typeof budget.next !== 'function' || typeof budget.observe !== 'function') {
    throw new TypeError('a budget rule has a name (a string), next() and observe(timing); this one does not.');
  }
  return budget;
}
