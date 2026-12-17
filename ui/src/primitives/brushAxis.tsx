/** Geometry of a brush in the plot's SVG coordinate system: one axis (a band) or both (a box). */
import type { JSX, PointerEvent } from 'react';
import type { Continues } from './rangeInForce.js';

export type BrushAxis = 'x' | 'y';
export interface BrushRange { start: number; span: number }

/** What a position is read from: the svg the event is on, and where on the page it is (a pointer event, or a wheel's). */
export type OnSvg = Pick<PointerEvent<SVGSVGElement>, 'currentTarget' | 'clientX' | 'clientY'>;

export function brushPosition(axis: BrushAxis, event: OnSvg, extent: number): number {
  const svg = event.currentTarget;
  if (axis === 'x') {
    const rect = svg.getBoundingClientRect();
    return (event.clientX - rect.left) * (extent / (rect.width || extent));
  }
  // Use the y row of the screen-to-SVG transform, including rotation and letterboxing.
  const matrix = svg.getScreenCTM?.();
  if (matrix) {
    const { b, d, f } = matrix.inverse();
    return b * event.clientX + d * event.clientY + f;
  }
  const rect = svg.getBoundingClientRect();
  return (event.clientY - rect.top) * (extent / (rect.height || extent));
}

/**
 * A drawn range on one axis; `continues` names the end (in data terms) that goes on past the plot, and
 * `excludes` the end that leaves its value out (drawn hollow).
 */
export interface BandRange extends BrushRange {
  readonly continues?: Continues;
  readonly excludes?: Continues;
  /** The whole range lies past the plot's end named by `continues`: it is drawn as the marker at that end. */
  readonly outside?: true;
}

/**
 * Where the named ends of a range stand, in svg units along its axis. The low-value end of an x axis
 * is its left edge; the low-value end of a y axis is its bottom edge (a y axis is drawn bottom-up).
 */
function edgesAt(axis: BrushAxis, range: BandRange, which: Continues | undefined): readonly number[] {
  if (which === undefined) return [];
  const [lowEdge, highEdge] = axis === 'x' ? [range.start, range.start + range.span] : [range.start + range.span, range.start];
  return which === 'both' ? [lowEdge, highEdge] : which === 'low' ? [lowEdge] : [highEdge];
}
const cutEdges = (axis: BrushAxis, range: BandRange): readonly number[] => edgesAt(axis, range, range.continues);

/**
 * A HOLLOW END: the range leaves this end's value out. The number line's open circle, drawn on the edge
 * where the band meets the plot's cross start, so a reader sees which edge is not in the range.
 */
function Hollow({ axis, at, crossStart }: { axis: BrushAxis; at: number; crossStart: number }): JSX.Element {
  return axis === 'x'
    ? <circle className="vzf-brush-excluded" cx={at} cy={crossStart} r={4} aria-hidden="true" />
    : <circle className="vzf-brush-excluded" cx={crossStart} cy={at} r={4} aria-hidden="true" />;
}

/** A dashed line on a cut edge: the range goes on past the plot there. */
function Cut({ axis, at, crossStart, crossSpan }: { axis: BrushAxis; at: number; crossStart: number; crossSpan: number }): JSX.Element {
  return axis === 'x'
    ? <line className="vzf-brush-cut" x1={at} x2={at} y1={crossStart} y2={crossStart + crossSpan} aria-hidden="true" />
    : <line className="vzf-brush-cut" x1={crossStart} x2={crossStart + crossSpan} y1={at} y2={at} aria-hidden="true" />;
}

/** The least length of a box's marker, when the other side lies past the plot too (the marker then stands at a corner). */
const CORNER = 6;

/**
 * A RANGE WHOLLY PAST ONE END OF THE PLOT: nothing of it is on the plot, so it is drawn as a marker on that
 * end, the dashed line a cut end has, that says the range goes on past the axis there. Its words are its
 * thumbs' and the chart's name; the marker's `<title>` repeats them for a pointer.
 */
function Beyond({ axis, range, crossStart, crossSpan, held }: { axis: BrushAxis; range: BandRange; crossStart: number; crossSpan: number; held: boolean }): JSX.Element {
  const at = range.start;
  const marks = {
    className: 'vzf-brush-cut vzf-brush-beyond',
    'data-continues': range.continues,
    ...(held ? { 'data-brush': 'beyond' } : {}),
    'aria-hidden': true as const,
  };
  const title = <title>the selected range continues past this end of the drawn axis</title>;
  return axis === 'x'
    ? <line {...marks} x1={at} x2={at} y1={crossStart} y2={crossStart + crossSpan}>{title}</line>
    : <line {...marks} x1={crossStart} x2={crossStart + crossSpan} y1={at} y2={at}>{title}</line>;
}

/**
 * The measured span on one axis covers the plot along the other. `held` marks the range the record holds
 * (`data-brush="in-force"`) rather than a drag's preview: a held range of no length is drawn as a line,
 * because a range of one value is still a range in force, and a cut end is drawn dashed.
 */
export function BrushBand({ axis, range, crossStart, crossSpan, held = false }: {
  axis: BrushAxis; range: BandRange | null; crossStart: number; crossSpan: number; held?: boolean;
}): JSX.Element | null {
  if (range?.outside === true) return <Beyond axis={axis} range={range} crossStart={crossStart} crossSpan={crossSpan} held={held} />;
  if (!range || range.span < 0 || (range.span === 0 && !held)) return null;
  const vertical = axis === 'y';
  const marks = {
    className: 'vzf-brush',
    ...(held ? { 'data-brush': 'in-force' } : {}),
    ...(range.continues === undefined ? {} : { 'data-continues': range.continues }),
    ...(range.excludes === undefined ? {} : { 'data-excludes': range.excludes }),
  };
  const end = crossStart + crossSpan;
  return (
    <>
      {range.span === 0
        ? <line {...marks} x1={vertical ? crossStart : range.start} x2={vertical ? end : range.start} y1={vertical ? range.start : crossStart} y2={vertical ? range.start : end} />
        : <rect {...marks} x={vertical ? crossStart : range.start} y={vertical ? range.start : crossStart}
          width={vertical ? crossSpan : range.span} height={vertical ? range.span : crossSpan} rx={2} />}
      {cutEdges(axis, range).map((at) => <Cut key={at} axis={axis} at={at} crossStart={crossStart} crossSpan={crossSpan} />)}
      {edgesAt(axis, range, range.excludes).map((at) => <Hollow key={`excluded-${at}`} axis={axis} at={at} crossStart={crossStart} />)}
    </>
  );
}

/** A range on both axes — a box. Each axis keeps its own cut marks (`data-continues-x`, `data-continues-y`). */
export function BrushBox({ x, y, held = false }: { x: BandRange; y: BandRange; held?: boolean }): JSX.Element {
  // a side wholly past the plot leaves no box to draw: the marker at that end says where the range is
  if (x.outside === true || y.outside === true) {
    return (
      <>
        {x.outside === true && <Beyond axis="x" range={x} crossStart={y.start} crossSpan={Math.max(y.span, CORNER)} held={held} />}
        {y.outside === true && <Beyond axis="y" range={y} crossStart={x.start} crossSpan={Math.max(x.span, CORNER)} held={held} />}
      </>
    );
  }
  return (
    <>
      <rect className="vzf-brush" {...(held ? { 'data-brush': 'in-force' } : {})}
        {...(x.continues === undefined ? {} : { 'data-continues-x': x.continues })}
        {...(y.continues === undefined ? {} : { 'data-continues-y': y.continues })}
        x={x.start} y={y.start} width={x.span} height={y.span} rx={2} />
      {cutEdges('x', x).map((at) => <Cut key={`x${at}`} axis="x" at={at} crossStart={y.start} crossSpan={y.span} />)}
      {cutEdges('y', y).map((at) => <Cut key={`y${at}`} axis="y" at={at} crossStart={x.start} crossSpan={x.span} />)}
      {edgesAt('x', x, x.excludes).map((at) => <Hollow key={`xe${at}`} axis="x" at={at} crossStart={y.start} />)}
      {edgesAt('y', y, y.excludes).map((at) => <Hollow key={`ye${at}`} axis="y" at={at} crossStart={x.start} />)}
    </>
  );
}
