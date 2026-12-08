/**
 * HOW A CHART'S MARKS ARE CUT INTO SLICES. A slice is a run of marks drawn in
 * one commit; a draw past a stated size is done a few slices a frame, so no
 * frame is held by it. Which marks share a slice is a real choice (even runs
 * here; a host may want its own, such as one slice per screen tile), so it is
 * a port, `SliceRule`, with one adapter, `evenSlices`.
 */

/** The marks `from` (included) to `to` (not included), counted over all the chart's marks; `run` is the series they belong to. */
export interface MarkSlice {
  readonly from: number;
  readonly to: number;
  readonly run: number;
}

/** Where one run's slices stand in a plan: `count` slices from the plan's slice `first`. */
export interface RunSlices {
  readonly first: number;
  readonly count: number;
}

export interface SlicePlan {
  /** `false`: every run is one slice and the chart draws in one pass, as it always did. */
  readonly sliced: boolean;
  /** Every slice, in mark order. */
  readonly slices: readonly MarkSlice[];
  /** One entry per run, in the order the runs were given. */
  readonly runs: readonly RunSlices[];
  /** How many marks there are, over all runs. */
  readonly marks: number;
}

/**
 * PORT: HOW THE MARKS ARE CUT INTO SLICES. `runs` is how many marks each run
 * holds: a run is a group of marks that stay together in the picture (a
 * line's series; a scatter has one run), so a slice never crosses from one
 * run into the next.
 *
 * Laws (`slices.test.ts` checks ours): the slices cover every mark exactly
 * once, in order, each inside one run; a run with no mark has no slice; an
 * unsliced plan has one slice per run that has marks.
 */
export interface SliceRule {
  /** A plain name, for a sentence. */
  readonly name: string;
  plan(runs: readonly number[]): SlicePlan;
}

/**
 * The most marks a chart draws in ONE pass. Past it the draw is sliced.
 * 10,000 because that is where one pass stops fitting in a frame's patience:
 * on the bench machine (`bench/draw/results/2026-12-08-one-pass.md`) 10,000
 * points take 40 to 51 ms to reach the DOM, which is the 50 ms at which a
 * browser calls a task long, and 100,000 take one task of 260 to 350 ms.
 */
export const WHOLE_DRAW_MARKS = 10_000;

/**
 * How many marks one slice holds, at least. 1,000 because one slice is the
 * least a frame can do: at the bench machine's 3 to 6 µs a point that is 3 to
 * 6 ms, inside the scheduler's 8 ms budget, so a frame draws one or two
 * slices and still answers a pointer.
 */
export const SLICE_MARKS = 1_000;

/**
 * The most slices one draw is cut into; past `MOST_SLICES` × `SLICE_MARKS`
 * marks the slices grow instead of their number. A frame that adds marks to
 * an SVG costs the browser time for every mark ALREADY in it (it paints the
 * plot again), so a draw's cost grows with frames × marks: on the bench
 * machine a million points in slices of 1,000 took 76 s (scatter) and 140 s
 * (line) to finish, where one pass took 4.5 s and 7.6 s
 * (`bench/draw/results/2026-12-08-layers-slices-of-1000.md`, `…-one-pass.md`).
 * With 32 slices they take 6.8 s and 11.9 s (`…-layers.md`). The price is
 * said, not hidden: from about 80,000 marks one slice is longer than the
 * scheduler's budget, and the scheduler's log has an `overrun` line for it.
 */
export const MOST_SLICES = 32;

export interface EvenSlicesOptions {
  /** The most marks drawn in one pass. Default `WHOLE_DRAW_MARKS`. */
  readonly whole?: number;
  /** The marks in one slice, at least. Default `SLICE_MARKS`. */
  readonly size?: number;
  /** The most slices the marks are cut into, when every run is cut evenly; a slice holds more than `size` marks to keep to it. Default `MOST_SLICES`. */
  readonly most?: number;
}

/**
 * Our adapter: up to `whole` marks are one pass; more are cut into slices of
 * `size` marks, or of as many as it takes to need no more than `most` slices,
 * run by run. A slice never crosses runs, so a plan can hold up to one slice
 * a run more than `most`.
 */
export function evenSlices(options: EvenSlicesOptions = {}): SliceRule {
  const whole = options.whole ?? WHOLE_DRAW_MARKS;
  const size = options.size ?? SLICE_MARKS;
  const most = options.most ?? MOST_SLICES;
  if (!Number.isInteger(whole) || whole < 0) throw new RangeError(`evenSlices: whole must be a whole number from 0 up, not ${String(whole)}`);
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`evenSlices: size must be a whole number from 1 up, not ${String(size)}`);
  if (!Number.isInteger(most) || most < 1) throw new RangeError(`evenSlices: most must be a whole number from 1 up, not ${String(most)}`);
  return {
    name: 'even slices',
    plan(runs) {
      const marks = runs.reduce((sum, n) => sum + n, 0);
      const sliced = marks > whole;
      const each = Math.max(size, Math.ceil(marks / most));
      const slices: MarkSlice[] = [];
      const places: RunSlices[] = [];
      let from = 0;
      runs.forEach((count, run) => {
        const first = slices.length;
        const step = sliced ? each : count;
        for (let at = 0; at < count; at += step) slices.push({ from: from + at, to: from + Math.min(count, at + step), run });
        places.push({ first, count: slices.length - first });
        from += count;
      });
      return { sliced, slices, runs: places, marks };
    },
  };
}

/** The plan's slice that holds mark `mark`, or -1 when no slice does. The slices are in mark order, so this halves its way there. */
export function sliceOf(plan: SlicePlan, mark: number): number {
  let lo = 0;
  let hi = plan.slices.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const slice = plan.slices[mid]!;
    if (mark < slice.from) hi = mid - 1;
    else if (mark >= slice.to) lo = mid + 1;
    else return mid;
  }
  return -1;
}

/** How many marks the first `slices` slices of a plan hold. */
export function marksIn(plan: SlicePlan, slices: number): number {
  let marks = 0;
  for (let i = 0; i < slices && i < plan.slices.length; i++) marks += plan.slices[i]!.to - plan.slices[i]!.from;
  return marks;
}

/** How many of run `run`'s slices are in the picture when the plan's first `drawn` slices are. A run the plan does not hold has none. */
export function drawnOf(plan: SlicePlan, run: number, drawn: number): number {
  const place = plan.runs[run];
  if (place === undefined) return 0;
  return Math.max(0, Math.min(place.count, drawn - place.first));
}

/** The first `count` slices of run `run`. */
export function runSlices(plan: SlicePlan, run: number, count: number): readonly MarkSlice[] {
  const first = plan.runs[run]?.first ?? 0;
  return plan.slices.slice(first, first + count);
}
