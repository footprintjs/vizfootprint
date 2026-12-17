import type { BrushAxis } from '../brushAxis.js';
import type { HeldRange } from '../rangeInForce.js';
import { pointerValue, roundToAxis, type LinearScale, type ScaleKind } from '../scales.js';

/** A thumb's words, put in the words of the end it stands on. */
export const saidAs = (said: Said, words: (text: string) => string): Said => ({ now: said.now, text: words(said.text) });

/** What a thumb says: a number for `aria-valuenow` and its words for `aria-valuetext`. */
export interface Said {
  readonly now: number;
  readonly text: string;
  /**
   * The bound the record would hold for this position, in the record's own type: the data's own key at a stop
   * (a date as the data writes it, a bucket's edge as its bin holds it). Landed for an end moved past the drawn
   * axis, where the chart's completion cannot read it. Absent: `now`, a number, is the bound.
   */
  readonly bound?: unknown;
}

/** What a chart tells the keyboard path of one axis. */
export interface BrushKeyOptions {
  /** The axis's title — the field's declared label when there is one (the axis title's own owner). */
  readonly label: string;
  /** What a thumb at this svg position says, in the axis's own format. */
  valueAt(px: number): Said;
  /**
   * What a thumb on a bound the record holds says, in the axis's own format; absent or `null`: what its position
   * says. It is asked only of a bound the chart's own reading placed on this axis (the `held` range it handed in).
   */
  say?(bound: unknown): Said | null;
  /** The svg positions a thumb rests on, ascending — what the chart's completion snaps to. Absent: a hundredth of the axis. */
  readonly stops?: readonly number[];
  /** Where a thumb's handle is drawn across the plot: its start and length along the other axis. */
  readonly crossStart: number;
  readonly crossSpan: number;
}

/** One axis of the brush, as the keys see it. */
export interface KeyAxis extends BrushKeyOptions {
  readonly axis: BrushAxis;
  /** The plot's two bounds on this axis, in svg units, `min < max`. */
  readonly min: number;
  readonly max: number;
  /** The range in force on this axis, or null. */
  readonly held: HeldRange | null;
}

/**
 * How each end of a landed range is landed, low value first: `true`, not moved, keeps the record's bound;
 * `false` takes the value the chart's completion reads at its position; `{ value }` is an end moved but
 * still past the drawn axis, landed at the bound its thumb says (`Said.bound`, else its number), since the
 * completion reads only the plot.
 */
export type LandedEnd = boolean | { readonly value: unknown };

/** How the ends of each axis's landed range are landed, one pair per axis. */
export type KeptEnds = readonly (readonly [LandedEnd, LandedEnd])[];

/** Steps across the whole drawn axis when the chart names no stops of its own. */
export const STEPS_ACROSS = 100;

/** How many steps Page Up, Page Down and a shifted arrow take. */
export const BIG_STEP = 10;

export const NEAR = 1e-9;

export type Span = readonly [number, number];

/** An end of a preview: a position moved to (measured from the axis's low-value end), or the record's own bound. */
export type End = number | 'kept';

export type Ends = readonly [End, End];

/** One axis measured from its low-value end: a y axis is drawn bottom-up, so its positions run backwards. */
export interface Line {
  readonly axis: KeyAxis;
  readonly length: number;
  /** The positions a thumb rests on, ascending, or none. */
  readonly stops: readonly number[];
  px(t: number): number;
  /**
   * The range in force, by data end: where each bound stands along the axis's line, past the plot too
   * (below 0 or above `length`), or ±Infinity for an end with no place on it (an open end). Null: none.
   */
  readonly held: Span | null;
}

export function lineOf(axis: KeyAxis): Line {
  const length = axis.max - axis.min;
  const rising = axis.valueAt(axis.max).now >= axis.valueAt(axis.min).now;
  const along = (px: number): number => (rising ? px - axis.min : axis.max - px);
  const stops = (axis.stops ?? []).map(along).sort((a, b) => a - b);
  const h = axis.held;
  let held: Span | null = null;
  if (h?.ends !== undefined) {
    // where each bound stands, past the plot too: a key moves it from there in data units (an open end has no place)
    held = [h.ends[0] === null ? -Infinity : along(h.ends[0]), h.ends[1] === null ? Infinity : along(h.ends[1])].sort((p, q) => p - q) as unknown as Span;
  } else if (h !== null) {
    // a range a host placed without its bounds' positions: an end past the plot has no place but its side
    const [a, b] = [along(h.start), along(h.start + h.span)].sort((p, q) => p - q) as [number, number];
    const low = h.outside === true || h.continues === 'low' || h.continues === 'both';
    const high = h.outside === true || h.continues === 'high' || h.continues === 'both';
    // a range wholly past one end has both its ends there
    held = h.outside === true
      ? (h.continues === 'low' ? [-Infinity, -Infinity] : [Infinity, Infinity])
      : [low ? -Infinity : a, high ? Infinity : b];
  }
  return { axis, length, stops, held, px: (t) => (rising ? axis.min + t : axis.max - t) };
}

export const clampTo = (line: Line, t: number): number => Math.min(line.length, Math.max(0, t));

/** Does this position stand on the drawn axis? */
export const onPlot = (line: Line, t: number): boolean => t >= -NEAR && t <= line.length + NEAR;

/** The lowest and highest place a thumb rests on: the first and last stop, or the axis's two ends. */
export const lowest = (line: Line): number => line.stops[0] ?? 0;

export const highest = (line: Line): number => line.stops[line.stops.length - 1] ?? line.length;

/** `count` steps from `t` towards `toward` (+1 = a larger value), by the axis's stops or its hundredths. */
export function stepped(line: Line, t: number, toward: number, count: number): number {
  if (line.stops.length > 0) {
    const ahead = toward > 0 ? line.stops.filter((s) => s > t + NEAR) : line.stops.filter((s) => s < t - NEAR).reverse();
    return ahead.length === 0 ? t : ahead[Math.min(count, ahead.length) - 1]!;
  }
  return t + toward * count * (line.length / STEPS_ACROSS);
}

/**
 * THE VALUE AT A THUMB'S POSITION on a number scale: on the plot, the value a pointer there records
 * (`pointerValue` — the axis's own end at its edge); past the plot (an end of a range in force past the drawn
 * axis), the scale's own inverse there, never the axis's end.
 */
export function valueAtThumb(scale: LinearScale, px: number): number {
  const [r0, r1] = scale.range;
  return px < Math.min(r0, r1) || px > Math.max(r0, r1) ? scale.invert(px) : pointerValue(scale, px);
}

/**
 * What a thumb on a number axis says: the value under it ({@link valueAtThumb}), shown to the precision of ONE KEY STEP (a hundredth of the drawn
 * axis), so the words never hide a move: on a linear axis rounded to the step's own decimal place (d3-format's
 * `precisionFixed(step)`: the place of the step's leading digit), on a logarithmic one to the significant
 * digits that tell this step from the next (`roundToAxis`); and written by the axis's own format (`format`,
 * the one its ticks are written by, with its unit; default `String`), which keeps every digit it is handed.
 */
export function valueOnScale(scale: LinearScale, kind?: ScaleKind, format: (value: number) => string = String): BrushKeyOptions['valueAt'] {
  const [r0, r1] = scale.range;
  const stepPx = Math.abs(r1 - r0) / STEPS_ACROSS;
  return (px) => {
    const value = valueAtThumb(scale, px);
    const step = Math.abs(scale.invert(px + stepPx) - scale.invert(px));
    const now = kind === 'log'
      ? roundToAxis(value, 0, 'log', step)
      : step > 0 && Number.isFinite(step) ? toPlace(value, Math.floor(Math.log10(step))) : value;
    return { now, text: format(now) };
  };
}

/** `value` rounded to the decimal place `10^place` (a negative place is a decimal digit), without binary dust. */
function toPlace(value: number, place: number): number {
  if (place < 0) return Number(value.toFixed(Math.min(100, -place)));
  const grain = 10 ** place;
  return Math.round(value / grain) * grain;
}
