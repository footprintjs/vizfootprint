/**
 * The scheduler's shapes: the two ports (`FrameSource`, `BudgetRule`), a job
 * and how it ends, and the log. The rules that act on them live in
 * `scheduler.ts`; see README.md.
 */

/** Who goes first in a slice: `hover` before `selection` before `draw`. */
export type JobPriority = 'hover' | 'selection' | 'draw';

/**
 * One piece of a job's work. It works until `deadline` (a time on the frame
 * source's clock, `FrameSource.now`) and returns how far the whole job has
 * come, a number from 0 to 1. Returning 1 ends the job as `done`.
 */
export type JobStep = (deadline: number) => number;

export interface JobOptions {
  readonly priority: JobPriority;
  /**
   * The layer this job draws. A newer job with the same key replaces an older
   * one that has not ended: the older one ends `cancelled`, and says so.
   */
  readonly key?: string;
}

/** How a job ended. Every job ends exactly once, as one of these. */
export type JobOutcome = 'done' | 'cancelled' | 'failed';

export interface JobEnd {
  readonly outcome: JobOutcome;
  /** The end in words, for example `job 3 ("points") was cancelled: replaced by job 4.` */
  readonly words: string;
  /** How many of its steps ran past their deadline. */
  readonly overruns: number;
  /** The value its step threw (`failed` only). The job's own value, handed back to its owner and never logged. */
  readonly thrown?: unknown;
}

/** A job the scheduler is running, as its owner sees it. */
export interface Job {
  readonly id: number;
  readonly priority: JobPriority;
  readonly key: string | undefined;
  /** The progress its last step returned (0 before any step). */
  progress(): number;
  /** How it ended, or `undefined` while it runs. */
  end(): JobEnd | undefined;
  /** Settles once, with how it ended. It never rejects: a failure is said, not thrown. */
  readonly ended: Promise<JobEnd>;
}

/**
 * PORT: WHEN THE NEXT SLICE MAY RUN, AND ITS DEADLINE. The scheduler asks for
 * one slice at a time and never holds two requests.
 *
 * Laws (`checkSchedulerAdapter` checks them): `now` is finite and never goes
 * back; a request is answered by exactly one call of `run`, later, never
 * inside `request` itself; `run` is handed a deadline no earlier than the
 * clock when it runs, or `Infinity` when the source sets none of its own (the
 * budget then decides); a cancelled request never runs, and cancelling twice
 * or after the run does nothing.
 *
 * A source that can lose a slice it was asked for (a browser task that
 * rejects, an idle deadline that throws) calls `fail` with why, in place of
 * `run`; the scheduler then fails the jobs waiting on that slice, in words.
 */
export interface FrameSource {
  /** A plain name, used in the scheduler's sentences. */
  readonly name: string;
  /** The clock every deadline is read against, in milliseconds. */
  now(): number;
  /** Asks for the next slice. Returns the cancel for that request. `fail` says the slice cannot be given. */
  request(run: (deadline: number) => void, fail?: (reason: unknown) => void): () => void;
}

/** What a slice was given and what it took, handed to the budget after every slice. */
export interface SliceTiming {
  /** The milliseconds the budget gave this slice. */
  readonly budget: number;
  /** The milliseconds the slice took, by the frame source's clock. */
  readonly used: number;
  /**
   * The milliseconds since the previous slice began, when the scheduler was
   * busy between the two (a run of back-to-back slices); absent for the first
   * slice after the queue was empty.
   */
  readonly interval?: number;
}

/** PORT: HOW MANY MILLISECONDS A SLICE GETS. */
export interface BudgetRule {
  readonly name: string;
  /** The budget for the next slice, in milliseconds: a finite number above 0. */
  next(): number;
  /** Told after every slice what it was given and what it took. */
  observe(timing: SliceTiming): void;
}

export interface SchedulerOptions {
  /** When slices run. Default: `animationFrame()` where the host has `requestAnimationFrame`, else `timer()`. */
  readonly frames?: FrameSource;
  /** How long a slice may take. Default: `fixed()`. */
  readonly budget?: BudgetRule;
}

/** One line of the scheduler's log. Every line carries its time on the frame source's clock and its words. */
export type SchedulerLogEntry =
  | { readonly kind: 'start'; readonly at: number; readonly job: number; readonly priority: JobPriority; readonly key: string | undefined; readonly words: string }
  | { readonly kind: 'progress'; readonly at: number; readonly job: number; readonly progress: number; readonly words: string }
  | { readonly kind: 'overrun'; readonly at: number; readonly job: number; readonly deadline: number; readonly by: number; readonly words: string }
  | { readonly kind: 'end'; readonly at: number; readonly job: number; readonly outcome: JobOutcome; readonly words: string }
  /** A job passed over for another `WAITING_LINE_SLICES` slices: strict priority starving it, said. */
  | { readonly kind: 'waiting'; readonly at: number; readonly job: number; readonly slices: number; readonly words: string }
  /** A port (the frame source or the budget) answered outside its laws; what the scheduler did instead. */
  | { readonly kind: 'port'; readonly at: number; readonly words: string };

/** The log as read: the newest lines, oldest first, and how many older lines were let go to keep it bounded. */
export interface SchedulerLog {
  readonly entries: readonly SchedulerLogEntry[];
  readonly dropped: number;
}

export interface Scheduler {
  /**
   * Starts a job. It runs in slices, highest priority first, until its step
   * returns 1 (`done`), its owner aborts or a newer job takes its key
   * (`cancelled`), or its step throws or returns something that is not a
   * progress (`failed`).
   */
  startJob(owner: AbortSignal, step: JobStep, options: JobOptions): Job;
  /** The jobs that have not ended. */
  pending(): number;
  /** The bounded log: a report for a reader, never the record. Nothing is computed from it. */
  log(): SchedulerLog;
}
