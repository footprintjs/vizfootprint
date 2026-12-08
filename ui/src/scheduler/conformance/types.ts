/**
 * ONE CASE A FRAME SOURCE IS CHECKED ON: a way the host gives the source its
 * turns. A source driven by the host's own clock (a timer, a real browser
 * frame) needs no `turn`: the check waits on real time. A source the host
 * turns itself (a game loop's tick, a stubbed browser global, `manual`) says
 * how in `turn`.
 */
export interface SchedulerAdapterCase {
  /** The case's name, used in the report's sentences. */
  readonly name: string;
  /**
   * Gives the source one turn: for `manual`, `() => frames.runSlice()`; for a
   * game loop, its tick. Absent: a turn is `TURN_MS` of real time, so run the
   * case with real timers.
   */
  readonly turn?: () => void | Promise<void>;
}

/**
 * The checks, one per law of the `FrameSource` port (`../types.ts`):
 *
 * - `shape`: a name (a non-empty string), `now()` and `request(run)`;
 * - `clock`: every reading of `now()` is a finite number, never below the one before;
 * - `slice`: a request returns a cancel and is answered by exactly one run, later, never inside the request,
 *   with a deadline that is a time no earlier than the clock at the run, or `Infinity`; cancelling after
 *   the run, twice, does nothing and throws nothing;
 * - `cancel`: a request cancelled at once never runs;
 * - `rearm`: a request made inside a run is answered by a later run;
 * - `scheduler`: a scheduler on the source runs a job of three slices to `done`.
 */
export type SchedulerAdapterStepName = 'shape' | 'clock' | 'slice' | 'cancel' | 'rearm' | 'scheduler';

/** One check: whether every case held it, and the sentence that says so or names each case that did not. */
export interface SchedulerAdapterStep {
  readonly step: SchedulerAdapterStepName;
  readonly ok: boolean;
  readonly detail: string;
}

/** What `checkSchedulerAdapter` found: one step per check, in a fixed order. */
export interface SchedulerAdapterReport {
  /** True iff every step passed. */
  readonly ok: boolean;
  readonly steps: readonly SchedulerAdapterStep[];
}
