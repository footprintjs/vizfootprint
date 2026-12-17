import { MAX_TICKS, type RoundTick, roundTicks, type RoundAxis, roundRun } from './round.js';

/** The width one character of a tick label takes, in CSS pixels: the stylesheet draws ticks in the mono font at 10px. An estimate, used only to decide whether labels fit. */
export const TICK_CHAR_PX = 6;

/** The height of one line of tick label, and the least gap two labels keep between them. */
export const TICK_LINE_PX = 10;

export const TICK_GAP_PX = 4;

/** A tick label that does not fit level is drawn on this slant, in degrees, ending at its tick… */
export const TICK_SLANT_DEG = 40;

/** …with that end this far below the axis line, in pixels. The room a slanted label has is counted from here. */
export const TICK_SLANT_DROP = 12;

/** The two edges of the drawing a horizontal label must stay between, in pixels. */
export type LabelEdges = readonly [min: number, max: number];

/**
 * WHERE A HORIZONTAL LABEL IS CENTRED: under its tick, unless that would put
 * part of it outside the drawing, in which case it is moved in by just enough
 * to be whole. The tick mark stays where the value is; only the words move.
 *
 * THE CONVENTION: Highcharts calls this `overflow: 'justify'` and Vega
 * `labelFlush`; both keep the end labels of an axis inside the chart. Without
 * it the last label of an axis ran past the right edge and lost a character.
 * A label wider than the whole drawing is centred in it.
 */
export function labelCentre(at: number, label: string, edges?: LabelEdges): number {
  if (edges === undefined) return at;
  const half = (label.length * TICK_CHAR_PX) / 2;
  const [min, max] = edges;
  if (max - min < half * 2) return (min + max) / 2;
  return Math.min(max - half, Math.max(min + half, at));
}

/** The stretch of the axis one label takes, in pixels: its width about its centre on a horizontal axis, a line of text on a vertical one. */
function labelSpan(tick: RoundTick, place: (value: number) => number, along: 'width' | 'height', edges?: LabelEdges): readonly [number, number] {
  const at = place(tick.value);
  if (along === 'height') return [at - TICK_LINE_PX / 2, at + TICK_LINE_PX / 2];
  const half = (tick.label.length * TICK_CHAR_PX) / 2;
  const centre = labelCentre(at, tick.label, edges);
  return [centre - half, centre + half];
}

/** Do these two labels stand too close? The same test whichever way the axis runs. A place that is not a number is never "too close": there is nothing to judge by. */
function touch(a: readonly [number, number], b: readonly [number, number]): boolean {
  return Math.max(b[0] - a[1], a[0] - b[1]) < TICK_GAP_PX;
}

/** Does every label keep its gap from the next? Each label is measured by its own width. */
export function labelsFit(ticks: readonly RoundTick[], place: (value: number) => number, along: 'width' | 'height', edges?: LabelEdges): boolean {
  for (let i = 1; i < ticks.length; i++) {
    if (touch(labelSpan(ticks[i - 1]!, place, along, edges), labelSpan(ticks[i]!, place, along, edges))) return false;
  }
  return true;
}

/**
 * ROUND TICKS AN AXIS HAS ROOM TO LABEL: `roundTicks` for the most ticks, up
 * to `target`, whose labels do not touch. An axis that has two round ticks to
 * show always shows at least two, because one label does not give a scale.
 *
 * In order, the first that holds:
 *
 *   1. A COARSER ROUND STEP. Fewer ticks are asked for until two or more
 *      labels fit. This is how the tick count is chosen where it follows the
 *      room (Observable Plot's `tickSpacing`; the D3 habit `ticks(width / 80)`):
 *      the scale picks the step, so the labels stay multiples of 1, 2 or 5.
 *   2. EVERY SECOND (third, …) of the finest round ticks, counted FROM ZERO,
 *      when no round step leaves two labels that fit. This is Vega's
 *      `labelOverlap: 'parity'`, anchored so the labels are still multiples of
 *      one step.
 *   3. ZERO AND ONE END of those ticks, when zero is among them and the pair
 *      fits: a zero line keeps its label for as long as any second label fits
 *      beside it.
 *   4. THE FIRST AND THE LAST of those ticks. Vega keeps two the same way.
 *      They may touch, on an axis too short for any two labels.
 *
 * "The finest round ticks" are `roundTicks` for the highest count, up to
 * `target`, that HAS a run of round ticks. The two ends written in full, which
 * `roundTicks` gives when there is no such run, are used only when no count
 * has one: a rounder answer is never passed over for them.
 *
 * Under 1 and 2 zero, a multiple of every step, is never the label that goes.
 */
export function roundTicksThatFit(lo: number, hi: number, target: number, place: (value: number) => number, along: 'width' | 'height', edges?: LabelEdges): readonly RoundTick[] {
  return roundAxisThatFits(lo, hi, target, place, along, edges).ticks;
}

/** The same fitted tick run also formats values placed between its ticks. */
export function roundAxisThatFits(lo: number, hi: number, target: number, place: (value: number) => number, along: 'width' | 'height', edges?: LabelEdges): RoundAxis {
  const most = Number.isFinite(target) ? Math.min(MAX_TICKS, Math.max(1, Math.floor(target))) : target > 0 ? MAX_TICKS : 1;
  let finestRun: RoundAxis | undefined;
  for (let count = most; count >= 1; count--) {
    const run = roundRun(lo, hi, count);
    if (run === undefined) continue;
    finestRun ??= run;
    if (run.ticks.length >= 2 && labelsFit(run.ticks, place, along, edges)) return run;
  }
  if (finestRun === undefined) return { ticks: roundTicks(lo, hi, most), format: String };
  const { ticks: finest, format } = finestRun;
  if (finest.length < 3) return finestRun;
  // which multiple of the step each tick is: the step is the distance between two neighbours
  const step = finest[1]!.value - finest[0]!.value;
  const multiple = (tick: RoundTick): number => Math.round(tick.value / step);
  const fits = (ticks: readonly RoundTick[]): boolean => ticks.length >= 2 && labelsFit(ticks, place, along, edges);
  for (let every = 2; every < finest.length; every++) {
    const ticks = finest.filter((tick) => multiple(tick) % every === 0);
    if (fits(ticks)) return { ticks, format };
  }
  const [first, last] = [finest[0]!, finest[finest.length - 1]!];
  const zero = finest.find((tick) => tick.value === 0);
  if (zero !== undefined && zero !== first && zero !== last) {
    // a pair with the further end was already tried above, as every k-th from zero: what is left is zero beside a near end
    for (const pair of [[zero, last], [first, zero]]) if (fits(pair)) return { ticks: pair, format };
  }
  return { ticks: [first, last], format };
}

/**
 * THE TICKS AN AXIS HAS ROOM TO LABEL, for ticks that are GIVEN and not evenly
 * spaced (a logarithmic axis's decades and its 1-2-5 run). It walks the axis
 * from the first tick and keeps each one whose label does not touch the last
 * one kept. Each label is measured by its own width. Labels that all fit are
 * returned as the same array.
 *
 * THE CONVENTION: Vega's `labelOverlap: 'greedy'`, which Vega-Lite uses for
 * logarithmic axes for the same reason: their ticks crowd at one end only, so
 * dropping every second label everywhere throws away labels that had room.
 * The walk can drop the last tick. When it would leave fewer than three
 * labels, the axis shows its first and its last instead, as Vega does, so a
 * two-label axis always names both ends.
 *
 * A tick that is dropped takes its mark with it, so nothing is drawn unlabelled.
 */
export function ticksThatFit<T extends RoundTick>(ticks: readonly T[], place: (value: number) => number, along: 'width' | 'height', edges?: LabelEdges): readonly T[] {
  if (ticks.length < 3) return ticks;
  const kept: T[] = [];
  let lastSpan: readonly [number, number] | undefined;
  for (const tick of ticks) {
    const span = labelSpan(tick, place, along, edges);
    if (lastSpan !== undefined && touch(lastSpan, span)) continue;
    kept.push(tick);
    lastSpan = span;
  }
  if (kept.length === ticks.length) return ticks;
  return kept.length < 3 ? [ticks[0]!, ticks[ticks.length - 1]!] : kept;
}

/**
 * THE LENGTH A LABEL MUST BE SQUEEZED TO so that all of it is drawn, or
 * `undefined` when it fits as written. `room` is the pixels between where the
 * label is anchored and the edge of the drawing.
 *
 * A LABEL IS SHOWN WHOLE OR NOT AT ALL. A label wider than the margin used to
 * be cut off by the edge of the drawing: "12345.0010" was drawn as "345.0010",
 * which is another number. Squeezed, it is harder to read and still says what
 * it says. (A margin that grows with its labels is the better answer and is
 * not this one: a chart's margin is also read by the frame that stacks charts.)
 */
export function squeezedLength(label: string, room: number): number | undefined {
  const natural = label.length * TICK_CHAR_PX;
  return room > 0 && natural > room ? room : undefined;
}
