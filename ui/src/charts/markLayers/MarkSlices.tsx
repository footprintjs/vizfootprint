/**
 * THE ALL-MARKS LAYER. A chart's marks, slice by slice, each slice its own
 * memoised group, with the two other drawings laid onto it:
 *
 *   1. ALL MARKS — every mark as a React element in its plain look, built by
 *      the chart's `MarkBuilder` once per slice and kept (`plain`, below) for
 *      as long as the builder is the same function. The chart memoises the
 *      builder on its data, encoding and plot size, so nothing else rebuilds
 *      a mark.
 *   2. THE SELECTION — what the selection lays on each mark of the slice
 *      (`selection`, one byte a mark: 0 for nothing, else the chart's own
 *      code, such as "dimmed" or "outlined"), decided by the chart only when
 *      its selection changes.
 *   3. THE HOVER — the slice's hovered marks and each one's hover (`hover`),
 *      found through the row index.
 *
 * A mark with nothing laid on it is handed to React as the SAME element it
 * was last time, and React leaves an unchanged element alone: no diff, no DOM
 * write. Each layer keeps what it built: a hover re-renders only the slices
 * that hold a hovered mark and builds only those marks, over the selection's
 * elements as they were; a selection change builds only the marks it lays
 * something on. A slice whose `selection` and `hover` are the ones it had
 * does not render at all.
 *
 * One element per mark, in mark order, carrying its own look: the markup is
 * what the chart drew before it had layers. A sliced plan wraps each slice in
 * `<g class="vzf-mark-slice">`, so a new slice is one node appended; a plan in
 * one pass has no wrapper and is byte for byte the markup it always was.
 */
import { Fragment, memo, useMemo, type ReactElement } from 'react';
import type { MarkHover } from '../hover/index.js';
import type { SliceHovers } from './rowIndex.js';
import { drawnOf, runSlices, type MarkSlice, type SlicePlan } from './slices.js';

/** What the selection and the hover lay on one mark. */
export interface MarkLook {
  /** What the selection lays on it: 0 for nothing, else the chart's own code (a scatter: 1 = dimmed; a line: 1 = selected, 2 = excluded). */
  readonly selection: number;
  /** Its hover, when any of its rows is hovered. */
  readonly hover: MarkHover | undefined;
}

/** A mark with nothing laid on it. */
export const PLAIN: MarkLook = { selection: 0, hover: undefined };

/** Draws mark `mark` in a look: the chart's one spelling of a mark, used for the plain mark and for every look laid on it. `null`: the mark draws nothing of this kind. */
export type MarkBuilder = (mark: number, look: MarkLook) => ReactElement | null;

/** What the selection lays on each slice: one byte a mark of the slice (`MarkLook.selection`), or `undefined` for a slice it lays nothing on. Indexed like the plan's slices. */
export type SliceSelections = readonly (Uint8Array | undefined)[];

/** The class a sliced plan's groups wear. */
export const SLICE_CLASS = 'vzf-mark-slice';

interface SliceProps {
  readonly slice: MarkSlice;
  readonly build: MarkBuilder;
  readonly selection: Uint8Array | undefined;
  readonly hover: ReadonlyMap<number, MarkHover> | undefined;
  readonly grouped: boolean;
}

const Slice = memo(function Slice({ slice, build, selection, hover, grouped }: SliceProps): ReactElement | null {
  // layer 1: the slice's marks in their plain look, built once for this builder
  const plain = useMemo(() => {
    const marks: (ReactElement | null)[] = [];
    for (let mark = slice.from; mark < slice.to; mark++) marks.push(build(mark, PLAIN));
    return marks;
  }, [slice, build]);
  // layer 2, laid on: only a mark the selection gives a code is built again, and only when the selection changes
  const selected = useMemo(
    () => (selection === undefined ? plain : plain.map((mark, at) => (selection[at] === 0 ? mark : build(slice.from + at, { selection: selection[at]!, hover: undefined })))),
    [plain, selection, slice, build],
  );
  // layer 3, laid on: only a hovered mark is built again; every other keeps the element it had
  let marks = selected;
  if (hover !== undefined) {
    const lit = selected.slice();
    for (const [mark, hovered] of hover) lit[mark - slice.from] = build(mark, { selection: selection?.[mark - slice.from] ?? 0, hover: hovered });
    marks = lit;
  }
  if (!grouped) return <>{marks}</>;
  // a slice that draws nothing (a line's points that carry no dot) adds no node
  return marks.some((mark) => mark !== null) ? <g className={SLICE_CLASS}>{marks}</g> : null;
});

export interface MarkSlicesProps {
  readonly plan: SlicePlan;
  /** Which run's slices to draw (a line draws each series' inside that series). Default: the plan's first run. */
  readonly run?: number;
  /** How many of the plan's slices are in the picture, counted from its first (`MarkDraw.slices`). */
  readonly drawn: number;
  readonly build: MarkBuilder;
  readonly selections: SliceSelections;
  readonly hovers: SliceHovers;
}

interface RunProps extends Omit<MarkSlicesProps, 'run' | 'drawn'> {
  readonly run: number;
  /** How many of the RUN's slices are in the picture. */
  readonly count: number;
}

const Run = memo(function Run({ plan, run, count, build, selections, hovers }: RunProps): ReactElement {
  const first = plan.runs[run]?.first ?? 0;
  return (
    <Fragment>
      {runSlices(plan, run, count).map((slice, at) => (
        <Slice key={slice.from} slice={slice} build={build} selection={selections[first + at]} hover={hovers.get(first + at)} grouped={plan.sliced} />
      ))}
    </Fragment>
  );
});

/**
 * One run's slices, as far as the draw has come. A run that is all drawn, or
 * not reached yet, is not rendered again while the draw adds slices to
 * another run: what it is handed is its OWN count.
 */
export function MarkSlices({ plan, run = 0, drawn, build, selections, hovers }: MarkSlicesProps): ReactElement {
  return <Run plan={plan} run={run} count={drawnOf(plan, run, drawn)} build={build} selections={selections} hovers={hovers} />;
}
