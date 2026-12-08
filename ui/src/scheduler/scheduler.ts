import { FRAME_BUDGET_MS, fixed } from './budget.js';
import { animationFrame } from './frames/animationFrame.js';
import { hostFunction } from './frames/host.js';
import { timer } from './frames/timer.js';
import { createLogBook } from './log.js';
import type { BudgetRule, FrameSource, Job, JobEnd, JobOptions, JobOutcome, JobPriority, JobStep, Scheduler, SchedulerOptions, SliceTiming } from './types.js';
import { jobName, ms, notProgress, overrunWords, percent, thrownWords } from './words.js';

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
interface JobRecord {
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
class ClockFault {
  constructor(readonly words: string) {}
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
 * - Priority is STRICT, with no ageing: a lower job runs only in the time the
 *   higher ones leave. A stream of hover jobs, or one hover job that overruns
 *   every slice, starves a draw for as long as it lasts. That is said, never
 *   silent: a job passed over for `WAITING_LINE_SLICES` slices writes a
 *   `waiting` line, and another every `WAITING_LINE_SLICES` slices after.
 * - A newer job with the same `key` replaces an older one, which ends
 *   `cancelled`; a newer job whose owner already aborted replaces nothing. An
 *   owner that aborts ends its job `cancelled`, at once, even during its step.
 * - Every job ends exactly once, as `done`, `cancelled` or `failed`, and the
 *   end is said: on `job.ended`, `job.end()` and the log. There is no frame
 *   cap and nothing is dropped.
 * - A step that returns past its deadline is an overrun: logged, and counted
 *   on the job's end. A step that throws, or returns anything but a number
 *   from 0 to 1, fails its own job only.
 * - A port that breaks its laws is said in the log (`port`). A frame source
 *   that cannot give a slice (its request throws, runs inside itself, or it
 *   reports a failure) and a clock that throws or reads no finite time fail
 *   the jobs waiting, each in words; the scheduler is never left stuck.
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
  /** The clock's last good reading: what a log line is stamped with when the clock cannot be read. */
  let lastReading = 0;

  /** The clock, checked: a reading that is not a finite time is a `ClockFault`. */
  function now(): number {
    let reading: unknown;
    try {
      reading = frames.now();
    } catch (thrown) {
      throw new ClockFault(`the frame source "${frames.name}" clock threw ${thrownWords(thrown)}`);
    }
    if (typeof reading !== 'number' || !Number.isFinite(reading)) throw new ClockFault(`the frame source "${frames.name}" clock read ${String(reading)}, not a finite time`);
    lastReading = reading;
    return reading;
  }

  /** A time for a log line, never a throw: the clock, or its last good reading. */
  function stamp(): number {
    try {
      return now();
    } catch {
      return lastReading;
    }
  }

  const port = (words: string) => book.write({ kind: 'port', at: stamp(), words });

  /** A broken clock: said once as a port fault, then every waiting job fails in its words. */
  function clockBroke(fault: ClockFault): void {
    port(`${fault.words}; the jobs waiting cannot keep a deadline, so they fail.`);
    failAll(fault.words);
  }

  function finish(job: JobRecord, outcome: JobOutcome, why: string, thrown?: { value: unknown }): void {
    // a job can be ended twice over: a step that aborts its own owner (ending the job) and then throws
    if (job.end !== undefined) return;
    const name = jobName(job.id, job.key);
    const said = outcome === 'done' ? `${name} is done.` : outcome === 'cancelled' ? `${name} was cancelled: ${why}.` : `${name} failed: ${why}.`;
    const end: JobEnd = Object.freeze({ outcome, words: said + overrunWords(job.overruns), overruns: job.overruns, ...(thrown === undefined ? {} : { thrown: thrown.value }) });
    const settle = job.settle as (end: JobEnd) => void;
    job.end = end;
    job.step = undefined;
    job.settle = undefined;
    const at = queue.indexOf(job);
    if (at >= 0) queue.splice(at, 1);
    book.write({ kind: 'end', at: stamp(), job: job.id, outcome, words: end.words });
    settle(end);
    if (!inSlice && queue.length === 0) disarm();
    // the end is settled before the owner's signal is touched, so a signal that throws here cannot undo it
    try {
      job.owner.removeEventListener('abort', job.onAbort);
    } catch (thrown) {
      port(`${name}'s owner threw ${thrownWords(thrown)} when the scheduler stopped listening to it; the job had already ended.`);
    }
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

  /** The source reports it cannot give a slice it was asked for. */
  function failed(token: object, reason: unknown): void {
    if (token !== armed) {
      port(`the frame source "${frames.name}" reported ${thrownWords(reason)} for a slice that was cancelled or had already run.`);
      return;
    }
    armed = undefined;
    cancelArmed = undefined;
    failAll(`the frame source "${frames.name}" could not give a slice: ${thrownWords(reason)}`);
  }

  function arm(): void {
    if (inSlice || armed !== undefined || queue.length === 0) return;
    const token = {};
    armed = token;
    requesting = true;
    let cancel: unknown;
    try {
      cancel = frames.request(
        (deadline) => slice(token, deadline),
        (reason) => failed(token, reason),
      );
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
    const fallback = FRAME_BUDGET_MS;
    try {
      const answer = budget.next();
      if (isBudget(answer)) return answer;
      port(`the budget "${budget.name}" answered ${String(answer)}, not a finite number of milliseconds above 0; this slice took the default ${ms(fallback)}.`);
    } catch (thrown) {
      port(`the budget "${budget.name}" threw ${thrownWords(thrown)}; this slice took the default ${ms(fallback)}.`);
    }
    return fallback;
  }

  /** The source's own deadline, when it is a time no earlier than the slice's start; otherwise none, and said. */
  function deadlineOf(given: unknown, start: number): number {
    if (typeof given === 'number' && !Number.isNaN(given) && given >= start) return given;
    const why = typeof given === 'number' && given < start ? `before the slice began at ${start}` : 'not a time';
    port(`the frame source "${frames.name}" gave the deadline ${String(given)}, ${why}; the budget alone set this slice's.`);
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
    job.since = slices;
    let result: unknown;
    try {
      result = (job.step as JobStep)(deadline);
    } catch (thrown) {
      finish(job, 'failed', `its step threw ${thrownWords(thrown)}`, { value: thrown });
      return;
    }
    if (job.end !== undefined) return;
    const at = now();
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

  /** After a slice: a job passed over for another `WAITING_LINE_SLICES` slices says so. */
  function sayWaiting(): void {
    for (const job of queue) {
      const waited = slices - job.since;
      if (waited > 0 && waited % WAITING_LINE_SLICES === 0) {
        book.write({ kind: 'waiting', at: stamp(), job: job.id, slices: waited, words: `${jobName(job.id, job.key)} has waited ${waited} slices without a step: older or higher-priority jobs took each one.` });
      }
    }
  }

  /** The steps of one slice, up to its deadline. Answers when it began. */
  function stepAll(given: unknown): { readonly start: number; readonly granted: number } {
    const start = now();
    const sourceDeadline = deadlineOf(given, start);
    const granted = budgetFor();
    const deadline = Math.min(sourceDeadline, start + granted);
    let stepped = 0;
    for (let job = next(); job !== undefined; job = next()) {
      if (stepped > 0 && now() >= deadline) break;
      stepped += 1;
      runStep(job, deadline);
    }
    return { start, granted };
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
    let ran: { readonly start: number; readonly granted: number };
    let used: number;
    try {
      ran = stepAll(given);
      used = now() - ran.start;
    } catch (fault) {
      // only the clock throws here: a step's throw, the budget's and the source's are each caught where they happen
      inSlice = false;
      lastStart = undefined;
      clockBroke(fault as ClockFault);
      return;
    }
    const timing: SliceTiming = { budget: ran.granted, used, ...(lastStart === undefined ? {} : { interval: ran.start - lastStart }) };
    try {
      budget.observe(timing);
    } catch (thrown) {
      port(`the budget "${budget.name}" threw ${thrownWords(thrown)} when told how a slice went; it keeps what it had.`);
    }
    sayWaiting();
    inSlice = false;
    if (queue.length === 0) {
      lastStart = undefined;
      return;
    }
    lastStart = ran.start;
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
      owner,
      onAbort: () => finish(job, 'cancelled', 'its owner was cancelled'),
      step,
      settle,
      progress: 0,
      overruns: 0,
      slice: 0,
      since: slices,
      end: undefined,
    };
    const handle: Job = Object.freeze({ id, priority: job.priority, key, progress: () => job.progress, end: () => job.end, ended });
    let fault: ClockFault | undefined;
    try {
      now();
    } catch (thrown) {
      fault = thrown as ClockFault;
    }
    book.write({ kind: 'start', at: stamp(), job: id, priority: job.priority, key, words: `${jobName(id, key)} started at ${job.priority} priority.` });
    // checked before the job is queued: a job that cannot run is never left waiting
    if (fault !== undefined) {
      port(`${fault.words}; ${jobName(id, key)} cannot keep a deadline, so it fails.`);
      finish(job, 'failed', fault.words);
      return handle;
    }
    if (owner.aborted) {
      finish(job, 'cancelled', 'its owner was cancelled before it started');
      return handle;
    }
    queue.push(job);
    if (key !== undefined) for (const older of queue.slice()) if (older !== job && older.key === key) finish(older, 'cancelled', `replaced by job ${id}`);
    owner.addEventListener('abort', job.onAbort);
    arm();
    return handle;
  }

  return Object.freeze({ startJob, pending: () => queue.length, log: () => book.read() });
}
