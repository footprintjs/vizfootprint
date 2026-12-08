import { FRAME_BUDGET_MS, fixed } from './budget.js';
import { animationFrame } from './frames/animationFrame.js';
import { hostFunction } from './frames/host.js';
import { timer } from './frames/timer.js';
import { createLogBook } from './log.js';
import type { BudgetRule, FrameSource, Job, JobEnd, JobOptions, JobOutcome, JobPriority, JobStep, Scheduler, SchedulerOptions, SliceTiming } from './types.js';
import { jobName, ms, notProgress, overrunWords, percent, thrownWords } from './words.js';

/** The priorities, first to last. A slice steps jobs in this order. */
export const PRIORITIES: readonly JobPriority[] = Object.freeze(['hover', 'selection', 'draw']);

/** One job, as the scheduler holds it. */
interface JobRecord {
  readonly id: number;
  readonly priority: JobPriority;
  readonly rank: number;
  readonly key: string | undefined;
  readonly step: JobStep;
  readonly owner: AbortSignal;
  readonly onAbort: () => void;
  readonly settle: (end: JobEnd) => void;
  progress: number;
  overruns: number;
  /** The slice it was last stepped in: a job is stepped at most once a slice. */
  slice: number;
  end: JobEnd | undefined;
}

const isAbortSignal = (owner: unknown): owner is AbortSignal =>
  typeof owner === 'object' &&
  owner !== null &&
  typeof (owner as AbortSignal).aborted === 'boolean' &&
  typeof (owner as AbortSignal).addEventListener === 'function' &&
  typeof (owner as AbortSignal).removeEventListener === 'function';

const isBudget = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;

/** The frame source a scheduler gets when none is given: animation frames in a browser, a plain timer elsewhere. */
function defaultFrames(): FrameSource {
  return hostFunction('requestAnimationFrame') !== undefined && hostFunction('cancelAnimationFrame') !== undefined ? animationFrame() : timer();
}

function readFrames(frames: FrameSource | undefined): FrameSource {
  if (frames === undefined) return defaultFrames();
  if (typeof frames !== 'object' || frames === null || typeof frames.name !== 'string' || typeof frames.now !== 'function' || typeof frames.request !== 'function') {
    throw new TypeError('a frame source has a name (a string), now() and request(run); this one does not.');
  }
  return frames;
}

function readBudget(budget: BudgetRule | undefined): BudgetRule {
  if (budget === undefined) return fixed();
  if (typeof budget !== 'object' || budget === null || typeof budget.name !== 'string' || typeof budget.next !== 'function' || typeof budget.observe !== 'function') {
    throw new TypeError('a budget rule has a name (a string), next() and observe(timing); this one does not.');
  }
  return budget;
}

/**
 * THE FRAME SCHEDULER: runs long jobs in slices, so a big draw never holds
 * the page. The core owns only the job rules; when a slice runs is the frame
 * source's (`frames`), how long it takes is the budget's (`budget`), both
 * passed in, never looked up.
 *
 * The rules, each pinned in `scheduler.test.ts`:
 *
 * - A slice steps jobs highest priority first (`PRIORITIES`), oldest first
 *   within one, each at most once, until its deadline: the budget from the
 *   slice's start, or the frame source's own deadline if that is sooner. The
 *   first step of a slice always runs, so work moves on however small the
 *   budget. A step that returns early hands the rest of the slice on.
 * - A newer job with the same `key` replaces an older one, which ends
 *   `cancelled`. An owner that aborts ends its job `cancelled`, at once, even
 *   during its step.
 * - Every job ends exactly once, as `done`, `cancelled` or `failed`, and the
 *   end is said: on `job.ended`, `job.end()` and the log. There is no frame
 *   cap and nothing is dropped.
 * - A step that returns past its deadline is an overrun: logged, and counted
 *   on the job's end. A step that throws, or returns anything but a number
 *   from 0 to 1, fails its own job only.
 * - A port that breaks its laws is said in the log (`port`); a frame source
 *   that cannot give a slice fails the jobs waiting on it, each in words.
 */
export function createScheduler(options: SchedulerOptions = {}): Scheduler {
  const frames = readFrames(options.frames);
  const budget = readBudget(options.budget);
  const book = createLogBook();
  const queue: JobRecord[] = [];
  let count = 0;
  let slices = 0;
  let inSlice = false;
  let requesting = false;
  let armed: object | undefined;
  let cancelArmed: (() => void) | undefined;
  let lastStart: number | undefined;

  const port = (words: string) => book.write({ kind: 'port', at: frames.now(), words });

  function finish(job: JobRecord, outcome: JobOutcome, why: string, thrown?: { value: unknown }): void {
    /* v8 ignore next -- the once-law's own guard: every caller asks first (a step's return, the queue, a removed listener), so a second end never reaches here */
    if (job.end !== undefined) return;
    const name = jobName(job.id, job.key);
    const said = outcome === 'done' ? `${name} is done.` : outcome === 'cancelled' ? `${name} was cancelled: ${why}.` : `${name} failed: ${why}.`;
    const end: JobEnd = Object.freeze({ outcome, words: said + overrunWords(job.overruns), overruns: job.overruns, ...(thrown === undefined ? {} : { thrown: thrown.value }) });
    job.end = end;
    job.owner.removeEventListener('abort', job.onAbort);
    queue.splice(queue.indexOf(job), 1);
    book.write({ kind: 'end', at: frames.now(), job: job.id, outcome, words: end.words });
    job.settle(end);
    if (!inSlice && queue.length === 0) disarm();
  }

  function failAll(why: string): void {
    for (const job of queue.slice()) finish(job, 'failed', why);
  }

  function disarm(): void {
    if (armed === undefined) return;
    const cancel = cancelArmed;
    armed = undefined;
    cancelArmed = undefined;
    lastStart = undefined;
    if (cancel === undefined) return;
    try {
      cancel();
    } catch (thrown) {
      port(`the frame source "${frames.name}" threw ${thrownWords(thrown)} when a slice was cancelled; nothing was waiting on it.`);
    }
  }

  function arm(): void {
    if (inSlice || armed !== undefined || queue.length === 0) return;
    const token = {};
    armed = token;
    requesting = true;
    let cancel: unknown;
    try {
      cancel = frames.request((deadline) => slice(token, deadline));
    } catch (thrown) {
      requesting = false;
      armed = undefined;
      failAll(`the frame source "${frames.name}" threw ${thrownWords(thrown)} when asked for a slice`);
      return;
    }
    requesting = false;
    if (armed !== token) return;
    if (typeof cancel === 'function') cancelArmed = cancel as () => void;
    else port(`the frame source "${frames.name}" gave no cancel for its slice; the slice cannot be called off.`);
  }

  function budgetFor(): number {
    try {
      const answer = budget.next();
      if (isBudget(answer)) return answer;
      port(`the budget "${budget.name}" answered ${String(answer)}, not a finite number of milliseconds above 0; this slice took the default ${ms(FRAME_BUDGET_MS)}.`);
    } catch (thrown) {
      port(`the budget "${budget.name}" threw ${thrownWords(thrown)}; this slice took the default ${ms(FRAME_BUDGET_MS)}.`);
    }
    return FRAME_BUDGET_MS;
  }

  function deadlineOf(given: unknown): number {
    if (typeof given === 'number' && !Number.isNaN(given)) return given;
    port(`the frame source "${frames.name}" gave the deadline ${String(given)}, not a time; the budget alone set this slice's.`);
    return Infinity;
  }

  /** The job a slice steps next: highest priority, then oldest (the queue is in start order), not yet stepped in this slice. */
  function next(): JobRecord | undefined {
    let best: JobRecord | undefined;
    for (const job of queue) if (job.slice !== slices && (best === undefined || job.rank < best.rank)) best = job;
    return best;
  }

  function runStep(job: JobRecord, deadline: number): void {
    job.slice = slices;
    let result: unknown;
    try {
      result = job.step(deadline);
    } catch (thrown) {
      finish(job, 'failed', `its step threw ${thrownWords(thrown)}`, { value: thrown });
      return;
    }
    if (job.end !== undefined) return;
    const at = frames.now();
    if (at > deadline) {
      job.overruns += 1;
      book.write({ kind: 'overrun', at, job: job.id, deadline, by: at - deadline, words: `${jobName(job.id, job.key)} ran ${ms(at - deadline)} past its deadline.` });
    }
    if (typeof result !== 'number' || !(result >= 0 && result <= 1)) {
      finish(job, 'failed', `its step ${notProgress(result)}`);
      return;
    }
    job.progress = result;
    book.write({ kind: 'progress', at, job: job.id, progress: result, words: `${jobName(job.id, job.key)} is at ${percent(result)}.` });
    if (result === 1) finish(job, 'done', '');
  }

  function slice(token: object, given: unknown): void {
    if (token !== armed) {
      port(`the frame source "${frames.name}" ran a slice that was cancelled or had already run; it was ignored.`);
      return;
    }
    armed = undefined;
    cancelArmed = undefined;
    if (requesting) {
      failAll(`the frame source "${frames.name}" ran a slice inside its own request, so the order of turns cannot be kept`);
      return;
    }
    inSlice = true;
    slices += 1;
    const start = frames.now();
    const sourceDeadline = deadlineOf(given);
    const granted = budgetFor();
    const deadline = Math.min(sourceDeadline, start + granted);
    let stepped = 0;
    for (let job = next(); job !== undefined; job = next()) {
      if (stepped > 0 && frames.now() >= deadline) break;
      stepped += 1;
      runStep(job, deadline);
    }
    const timing: SliceTiming = { budget: granted, used: frames.now() - start, ...(lastStart === undefined ? {} : { interval: start - lastStart }) };
    try {
      budget.observe(timing);
    } catch (thrown) {
      port(`the budget "${budget.name}" threw ${thrownWords(thrown)} when told how a slice went; it keeps what it had.`);
    }
    inSlice = false;
    if (queue.length === 0) {
      lastStart = undefined;
      return;
    }
    lastStart = start;
    arm();
  }

  function startJob(owner: AbortSignal, step: JobStep, options: JobOptions): Job {
    if (!isAbortSignal(owner)) throw new TypeError('a job needs an owner: an AbortSignal that cancels it.');
    if (typeof step !== 'function') throw new TypeError('a job needs a step: a function of a deadline that returns a progress from 0 to 1.');
    const priority = (options as JobOptions | undefined)?.priority;
    const rank = PRIORITIES.indexOf(priority as JobPriority);
    if (rank < 0) throw new RangeError(`a job's priority is one of ${PRIORITIES.join(', ')}; it was ${String(priority)}.`);
    const key = options.key;
    if (key !== undefined && typeof key !== 'string') throw new TypeError(`a job's key names its layer as a string; it was ${String(key)}.`);
    count += 1;
    const id = count;
    let settle!: (end: JobEnd) => void;
    const ended = new Promise<JobEnd>((resolve) => {
      settle = resolve;
    });
    const job: JobRecord = {
      id,
      priority: priority as JobPriority,
      rank,
      key,
      step,
      owner,
      onAbort: () => finish(job, 'cancelled', 'its owner was cancelled'),
      settle,
      progress: 0,
      overruns: 0,
      slice: 0,
      end: undefined,
    };
    queue.push(job);
    book.write({ kind: 'start', at: frames.now(), job: id, priority: job.priority, key, words: `${jobName(id, key)} started at ${job.priority} priority.` });
    if (key !== undefined) for (const older of queue.slice()) if (older !== job && older.key === key) finish(older, 'cancelled', `replaced by job ${id}`);
    if (owner.aborted) finish(job, 'cancelled', 'its owner was cancelled');
    else {
      owner.addEventListener('abort', job.onAbort);
      arm();
    }
    return Object.freeze({ id, priority: job.priority, key, progress: () => job.progress, end: () => job.end, ended });
  }

  return Object.freeze({ startJob, pending: () => queue.length, log: () => book.read() });
}
