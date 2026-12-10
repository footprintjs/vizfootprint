/**
 * THE RANGE IN FORCE, READ ONTO A DRAWN AXIS — the one owner of where a chart draws the range its own
 * clause holds, and of the words it says when that range cannot be drawn.
 *
 * A brushing chart's band is a reading of the record, not what the last drag left: the chart is handed
 * its own clause (`RenderSelection.clauses` under `selfClauseId`) at every render, and this module turns
 * the clause's two bounds into pixels through the chart's OWN scale. So an agent's act, a restored
 * session, a step back or forward and a clear all draw what the record holds, the same as a drag does.
 *
 * Three answers, never a guess:
 *   - DRAWN: the two edges are the scale's images of the two bounds. A side that reaches past the drawn
 *     axis (or is open, `null`) is cut at the plot's edge and marked as going on (`continues`, in DATA
 *     terms: `'low'` is the axis's low-value end, whatever side of the plot it stands on);
 *   - OUTSIDE: the whole range lies past one end of the axis. Nothing is drawn; the chart says so in words;
 *   - UNPLACED / EMPTY: a bound this axis cannot read (a date on a number axis), or a low bound above the
 *     high one, or one value that an end leaves out (a range that holds no value). Said in words, never drawn.
 *
 * An end that LEAVES ITS VALUE OUT (`{ exclusive: v }`, the end a bar press lands on every bin but the last) is
 * drawn at its value, the same pixels as a kept end, and named in `excludes` (in data terms), so the band draws
 * that edge as a hollow end — the number line's open circle. The words are the library's one owner of range words
 * (`vizfootprint/session` · `rangeWords`): "at least 20, less than 30".
 */
import { clauseMatcher, readEnd, type IntervalClause, type ReadEnd } from 'vizfootprint/data';
import { rangeEndWords, rangeWords } from 'vizfootprint/session';
import { selfSelectedCell, selfSelectedRange } from '../contract/selection.js';
import type { RenderSelection } from '../contract/types.js';
import type { LinearScale, ScaleKind } from './scales.js';

/** One drawn axis a range is read onto: the chart's own scale, its curve, and how a bound becomes a position. */
export interface RangeAxis {
  readonly scale: LinearScale;
  readonly kind?: ScaleKind;
  /** A bound in the scale's own quantity (an epoch for a date), or `null` when this axis cannot read it. Default: a finite number as itself. */
  readonly read?: (bound: unknown) => number | null;
}

/** Which end of the axis a cut range goes on past, in data terms. */
export type Continues = 'low' | 'high' | 'both';

/** A range as drawn: its start and length in the svg's own units, which end goes on past the plot, and which end leaves its value out. */
export interface HeldSpan {
  readonly start: number;
  readonly span: number;
  readonly continues?: Continues;
  /** The end (in data terms) that leaves its value out and is drawn at it, as a hollow end; absent when both ends keep theirs. */
  readonly excludes?: Continues;
}

/**
 * The range in force on one axis as a brush's keys read it: where it is drawn (`start`, `span`, cut at the
 * plot), which data ends go on past the plot (`continues`), the record's own two bounds, low value first
 * (`bounds`), and whether the WHOLE range lies past the plot (`outside`: then `span` is 0 at that end, and
 * `continues` names the end). A thumb says the bound the record holds, never the plot's edge, and an end
 * the person did not move keeps it exactly.
 */
export interface HeldRange extends HeldSpan {
  readonly bounds?: readonly [unknown, unknown];
  readonly outside?: true;
  /**
   * Where each of the record's two bounds stands on the axis, low value first, in the svg's own units and
   * PAST THE PLOT TOO (the scale's image of the bound, never cut); `null` for an end with no place on the
   * axis (an open end, or one at or below zero on a logarithm). The keys move an end past the plot from
   * here, in data units. Absent (a host's own range): an end past the plot is known only by its side.
   */
  readonly ends?: readonly [number | null, number | null];
}

export type SpanReading =
  | { readonly drawn: HeldSpan }
  | { readonly missing: 'outside'; readonly side: 'low' | 'high' }
  | { readonly missing: 'unplaced' | 'empty' };

/** Below this many svg units a bound is ON the axis's end, not past it (a scale's round trip is not exact). */
const EPSILON = 1e-6;

/**
 * THE ONE CHECK a numeric bound passes before any chart places it: a finite number, or nothing. `NaN` and
 * `±Infinity` have no place on a drawn axis, so a chart that reads them through this says "cannot be placed"
 * instead of drawing `NaN` or a range cut at an end it never reaches. Every chart's `read` asks it.
 */
export const finiteBound = (bound: unknown): number | null => (typeof bound === 'number' && Number.isFinite(bound) ? bound : null);

/** Which ends leave their value out, in data terms. */
function excludedEnds(lo: ReadEnd | null, hi: ReadEnd | null): Continues | undefined {
  const low = lo?.exclusive === true;
  const high = hi?.exclusive === true;
  return low && high ? 'both' : low ? 'low' : high ? 'high' : undefined;
}

/**
 * Read a clause's `[lo, hi]` onto one axis. `null` (or a missing bound) is an open side: it runs to that
 * end of the axis and past it. On a logarithmic axis a bound at or below zero stands below the low end. An end
 * that leaves its value out stands at its value; a range whose two ends are one value it leaves out is empty.
 */
export function spanOnAxis(bounds: readonly [unknown, unknown], axis: RangeAxis): SpanReading {
  const [r0, r1] = axis.scale.range;
  // `along` measures from the axis's low-value end towards its high-value end, so a y axis (drawn bottom-up) reads like an x
  const direction = r1 >= r0 ? 1 : -1;
  const length = Math.abs(r1 - r0);
  const read = axis.read ?? finiteBound;
  const ends = [readEnd(bounds[0]), readEnd(bounds[1])] as const;
  const values = ends.map((end) => (end === null ? null : read(end.value)));
  const along = (at: 0 | 1, open: number): number | null => {
    if (ends[at] === null) return open;
    const value = values[at]!;
    if (value === null) return null;
    if (axis.kind === 'log' && !(value > 0)) return -Infinity;
    return (axis.scale(value) - r0) * direction;
  };
  const lo = along(0, -Infinity);
  const hi = along(1, Infinity);
  if (lo === null || hi === null) return { missing: 'unplaced' };
  const excludes = excludedEnds(ends[0], ends[1]);
  if (lo > hi + EPSILON || (excludes !== undefined && values[0] !== null && values[0] === values[1])) return { missing: 'empty' };
  if (hi < -EPSILON) return { missing: 'outside', side: 'low' };
  if (lo > length + EPSILON) return { missing: 'outside', side: 'high' };
  const low = lo < -EPSILON;
  const high = hi > length + EPSILON;
  const onAxis = (t: number): number => r0 + Math.min(Math.max(t, 0), length) * direction;
  const a = onAxis(lo);
  const b = onAxis(Math.max(hi, lo));
  const continues: Continues | undefined = low && high ? 'both' : low ? 'low' : high ? 'high' : undefined;
  // a hollow end is drawn only where the range ends ON the plot: a cut end goes on past it
  const hollow = excludes === undefined ? undefined : excludedEnds(low ? null : ends[0], high ? null : ends[1]);
  return { drawn: { start: Math.min(a, b), span: Math.abs(b - a), ...(continues === undefined ? {} : { continues }), ...(hollow === undefined ? {} : { excludes: hollow }) } };
}

/** Where each bound of a range stands on the axis, past the plot too, or `null` where it has no place ({@link HeldRange.ends}). */
export function endsOnAxis(bounds: readonly [unknown, unknown], axis: RangeAxis): readonly [number | null, number | null] {
  const read = axis.read ?? finiteBound;
  const at = (bound: unknown): number | null => {
    const end = readEnd(bound);
    const value = end === null ? null : read(end.value);
    return value === null || (axis.kind === 'log' && !(value > 0)) ? null : axis.scale(value);
  };
  return [at(bounds[0]), at(bounds[1])];
}

/**
 * DOES THIS RANGE HOLD A POSITION? The library's own row test (`clauseMatcher`, one owner of "is this value in
 * the range"), decided once per range: each end kept, left out or absent, and a bound that is not a number holds
 * no number at all (no cross-type coercion). For a chart that outlines the marks inside its own range.
 */
export function positionTest(bounds: readonly [unknown, unknown]): (at: number) => boolean {
  const test = clauseMatcher({ kind: 'interval', field: 'at', value: bounds as IntervalClause['value'] });
  return (at) => test({ at });
}

/** A range end's value — the value inside `{ exclusive: v }` for an end that leaves it out — or `null` for an absent end. */
export function endValue(end: unknown): unknown {
  return readEnd(end)?.value ?? null;
}

/**
 * ONE END OF THE RECORDED RANGE, AS A THUMB SAYS IT: the value a chart places and says, and the words around the
 * chart's own words for it, by the one owner of range words (`rangeEndWords`) — none for a kept end, the end's own
 * comparison for one that leaves its value out ("less than 30"), and after a date-only end the moment it is
 * compared as, where the range's sentence says it ("after 1 Jan 00:00 UTC"). The chart's words are the chart's:
 * its formatter was handed the end's value, and what the owner adds stands outside them. `null` for an absent
 * end. `k` is the end: 0 low, 1 high.
 */
export function endSaid(bounds: readonly [unknown, unknown], k: 0 | 1): { readonly value: unknown; readonly words: (text: string) => string } | null {
  const end = readEnd(bounds[k]);
  if (end === null) return null;
  return { value: end.value, words: (text) => rangeEndWords(bounds, k, () => text) ?? text };
}

/** The drawn span, or nothing. */
export function drawnSpan(reading: SpanReading | null): HeldSpan | null {
  return reading !== null && 'drawn' in reading ? reading.drawn : null;
}

/**
 * How a range's two bounds are said — the library's one owner of range words (`rangeWords`): "10 – 20",
 * "up to 20", "at least 10", "at least 10, less than 20", and a stored range no act door admits with how it is
 * read ("9 – 3 (keeps no row: the low end is above the high end)"). An end it cannot say (a value of no kind a range
 * holds) is said by the chart's own format, end by end. The chart's format is handed each end's VALUE, as recorded,
 * and nothing else; the moment a date-only end is compared as is added after the chart's words by the owner, so a
 * date axis says "up to 31 May 00:00 UTC", the day in its own format and the moment in the sentence's.
 */
function spanWords(bounds: readonly [unknown, unknown], format: (bound: unknown) => string): string {
  const said = rangeWords(bounds, format);
  if (said !== undefined) return said;
  const [lo, hi] = [readEnd(bounds[0]), readEnd(bounds[1])];
  return `${lo === null ? 'no lower limit' : format(lo.value)} – ${hi === null ? 'no upper limit' : format(hi.value)}`;
}

const WHY: Readonly<Record<'outside' | 'unplaced' | 'empty', string>> = {
  outside: 'lies outside the drawn axis',
  unplaced: 'cannot be placed on this axis',
  empty: 'holds no value',
};

/**
 * The sentence for a range in force that is not drawn — said in the chart's accessible name, never
 * silently absent. `label` is the axis title (the field's declared label when there is one).
 */
export function rangeNote(missing: 'outside' | 'unplaced' | 'empty', label: string, bounds: readonly [unknown, unknown], format: (bound: unknown) => string = String): string {
  return `the selected range of ${label}, ${spanWords(bounds, format)}, ${WHY[missing]}`;
}

/**
 * The sentence for a range in force on a field no axis of this chart draws (the chart was re-encoded since).
 * `title` is what the field is called: its declared label, by the owner the axis titles use.
 */
export function undrawnRangeNote(title: string): string {
  return `the selected range is on ${title}, which no axis here draws`;
}

/** A drawn axis of a chart, with the field it draws and the words its title says. */
export interface DrawnAxis extends RangeAxis {
  readonly field: string;
  /** The axis title — the field's declared label when there is one. */
  readonly label: string;
  /** How a bound is said in words (a day for a date). Default: `String`. */
  readonly format?: (bound: unknown) => string;
}

/** What a chart draws for its own range in force: a band on x, a band on y, a box (both), or nothing — and the words for what it cannot draw. */
export interface InForce {
  readonly x?: HeldSpan;
  readonly y?: HeldSpan;
  readonly notes: readonly string[];
  /**
   * The range in force on each axis as the brush's keys read it — drawn, or wholly past one end of the axis
   * (not drawn, but still the record's range: a key may move it, and an end not moved keeps its bound).
   */
  readonly held?: { readonly x?: HeldRange; readonly y?: HeldRange };
}

const NOTHING: InForce = { notes: [] };

/**
 * THE CHART'S OWN RANGE, AS IT DRAWS IT. Reads the view's own clause (the interval it holds, with its field,
 * or the cell it holds on two fields) onto the axes the chart draws. An interval is drawn on the axis that
 * draws its field; a cell on the two axes that draw its two fields, in either order, as a box — and only
 * whole: a box with a side that cannot be drawn is not drawn, and that side is said. Any other clause (a
 * point, a match) is not a range, and this reads nothing for it.
 */
export function inForceOn(selection: RenderSelection | undefined, axes: { readonly x?: DrawnAxis; readonly y?: DrawnAxis }, titleOf: (field: string) => string = String): InForce {
  if (selection === undefined) return NOTHING;
  const along = [axes.x, axes.y].filter((axis): axis is DrawnAxis => axis !== undefined);
  const axisOf = (field: string): 'x' | 'y' | undefined => (axes.x?.field === field ? 'x' : axes.y?.field === field ? 'y' : undefined);
  interface Side { readonly span?: HeldSpan; readonly held?: HeldRange; readonly note?: string }
  const read = (channel: 'x' | 'y', bounds: readonly [unknown, unknown]): Side => {
    const axis = axes[channel]!;
    const reading = spanOnAxis(bounds, axis);
    if ('drawn' in reading) return { span: reading.drawn, held: { ...reading.drawn, bounds, ends: endsOnAxis(bounds, axis) } };
    const note = rangeNote(reading.missing, axis.label, bounds, axis.format);
    if (reading.missing !== 'outside') return { note };
    // wholly past one end: not drawn, but still the range in force — its keys stand at that end and say its bounds
    const [r0, r1] = axis.scale.range;
    const edge = reading.side === 'low' ? r0 : r1;
    return { note, held: { start: edge, span: 0, continues: reading.side, bounds, outside: true, ends: endsOnAxis(bounds, axis) } };
  };
  const range = selfSelectedRange(selection);
  if (range !== null) {
    const channel = axisOf(range.field);
    if (channel === undefined) return along.length === 0 ? NOTHING : { notes: [undrawnRangeNote(titleOf(range.field))] };
    const { span, held, note } = read(channel, range.bounds);
    const keys = held === undefined ? {} : { held: { [channel]: held } };
    return span !== undefined ? { [channel]: span, notes: [], ...keys } : { notes: [note!], ...keys };
  }
  const cell = selfSelectedCell(selection);
  if (cell === null) return NOTHING;
  const first = axisOf(cell.fields[0]);
  const second = axisOf(cell.fields[1]);
  if (first === undefined || second === undefined || first === second) return { notes: [undrawnRangeNote(`${titleOf(cell.fields[0])} and ${titleOf(cell.fields[1])}`)] };
  // a side that is one value is a range of one value; a side that is null (IS NULL) has no place on an axis
  const side = (channel: 'x' | 'y', value: unknown): Side =>
    value === null ? { note: `the selected ${axes[channel]!.label} is an empty value, which has no place on this axis` }
      : read(channel, Array.isArray(value) ? [value[0], value[1]] : [value, value]);
  const sides = [side(first, cell.values[0]), side(second, cell.values[1])] as const;
  const notes = sides.flatMap((side) => (side.note === undefined ? [] : [side.note]));
  // the keys hold the box only when both of its sides are a range they can read (drawn, or wholly past an end)
  const keys = sides[0].held !== undefined && sides[1].held !== undefined ? { held: { [first]: sides[0].held, [second]: sides[1].held } } : {};
  if (notes.length > 0) return { notes, ...keys };
  return { [first]: sides[0].span!, [second]: sides[1].span!, notes: [], ...keys };
}
