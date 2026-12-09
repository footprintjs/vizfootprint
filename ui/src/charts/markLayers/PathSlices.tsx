/**
 * THE PATHS THAT JOIN A RUN'S MARKS, slice by slice. A line is not one
 * element per mark: its path joins many. Drawn in slices, each slice draws
 * the stretch of path that reaches its marks (`pathPieces`), as its own
 * memoised group, so a new slice appends one node and no path already drawn
 * is written again.
 *
 * The paths wear the hover of the RUN they belong to (a line's series), which
 * the chart hands whole. A run whose hover is the one it had renders nothing;
 * one whose hover changed builds its paths again, a path a slice, and the
 * chart's builder keeps each path's geometry so only the look is new.
 *
 * A plan in one pass has no wrapper: its paths are the markup the chart
 * always drew.
 */
import { Fragment, memo, useMemo, type ReactElement } from 'react';
import type { MarkHover } from '../hover/index.js';
import { SLICE_CLASS } from './MarkSlices.js';
import { drawnOf, runSlices, type MarkSlice, type SlicePlan } from './slices.js';

/** Draws the paths that reach one slice's marks, under their run's hover: the chart's one spelling of a path. */
export type PathBuilder = (slice: MarkSlice, hover: MarkHover) => readonly ReactElement[];

interface SlicePathsProps {
  readonly slice: MarkSlice;
  readonly build: PathBuilder;
  readonly hover: MarkHover;
  readonly grouped: boolean;
}

const SlicePaths = memo(function SlicePaths({ slice, build, hover, grouped }: SlicePathsProps): ReactElement | null {
  const paths = useMemo(() => build(slice, hover), [slice, build, hover]);
  if (!grouped) return <>{paths}</>;
  // a slice that joins nothing (a single point, a gap) adds no node
  return paths.length > 0 ? <g className={SLICE_CLASS}>{paths}</g> : null;
});

export interface PathSlicesProps {
  readonly plan: SlicePlan;
  /** Which run's paths to draw. */
  readonly run: number;
  /** How many of the plan's slices are in the picture, counted from its first (`MarkDraw.slices`). */
  readonly drawn: number;
  readonly build: PathBuilder;
  /** The run's hover: the same object for as long as the hover is the same, so its paths are left alone. */
  readonly hover: MarkHover;
}

interface RunProps extends Omit<PathSlicesProps, 'drawn'> {
  /** How many of the RUN's slices are in the picture. */
  readonly count: number;
}

const Run = memo(function Run({ plan, run, count, build, hover }: RunProps): ReactElement {
  return (
    <Fragment>
      {runSlices(plan, run, count).map((slice) => (
        <SlicePaths key={slice.from} slice={slice} build={build} hover={hover} grouped={plan.sliced} />
      ))}
    </Fragment>
  );
});

/** One run's paths, as far as the draw has come (a run the draw is not adding to is not rendered again: `MarkSlices`). */
export function PathSlices({ plan, run, drawn, build, hover }: PathSlicesProps): ReactElement {
  return <Run plan={plan} run={run} count={drawnOf(plan, run, drawn)} build={build} hover={hover} />;
}
