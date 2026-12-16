/**
 * TICK FITTING — what to do when a category label is wider than its band.
 *
 * A bar chart with fifteen long categories in a narrow panel used to draw
 * every label on top of its neighbours. The fix is a pure decision, made once
 * for the AXIS ({@link slantsLabels}): while every label fits its band they all
 * stay horizontal and whole; once one does not, they are all drawn on a slant,
 * and each is clipped with an ellipsis to the room beneath the axis (the full
 * text goes in a `<title>` so hover still names it). The chart asks the same
 * question of its value labels and simply omits them all when one would
 * collide — a number that cannot be read is worse than none.
 */
import { TICK_SLANT_DEG, clipToWidth } from '../primitives/scales.js';

/** Pixels one tick character occupies (`.vzf-tick` is 10px monospace ≈ 6px advance). */
export const TICK_CHAR_PX = 6;
/** Pixels one value-label character occupies (`.vzf-barval` is 11px monospace ≈ 6.6px advance). */
export const VALUE_CHAR_PX = 6.6;
/** The slant, in degrees, for labels that do not fit horizontally (`TICK_SLANT_DEG`, the tick rules' one number). */
export const TICK_ANGLE = TICK_SLANT_DEG;

export interface TickFit {
  /** Draw the label on the slant (anchored at its end) rather than flat. */
  readonly rotate: boolean;
  /** The text to draw — the label, or its head plus an ellipsis. */
  readonly text: string;
  /** True when `text` is not the whole label. */
  readonly clipped: boolean;
}

/** Whether `text` fits inside `band` pixels (at tick size unless `charPx` says otherwise). */
export function fitsBand(text: string, band: number, charPx: number = TICK_CHAR_PX): boolean {
  return text.length * charPx <= band;
}

/**
 * Does an axis write its labels on the slant? All of them, or none: one label
 * wider than its band turns the whole row, as a chart library's axis does
 * (Vega-Lite, Highcharts and Plotly turn an axis, never one name on it).
 */
export function slantsLabels(labels: readonly string[], band: number): boolean {
  return labels.some((label) => !fitsBand(label, band));
}

/**
 * Write `label` the way its axis does ({@link slantsLabels}): flat and whole,
 * or slanted and clipped to what the slant can hold within BOTH its rooms —
 * `room` px beneath the axis and `leftRoom` px between the tick and the
 * chart's left edge. A slanted label runs down AND left, and the leftmost tick
 * has the least room to its left.
 */
export function fitTick(label: string, slanted: boolean, room: number, leftRoom: number = Infinity): TickFit {
  if (!slanted) return { rotate: false, text: label, clipped: false };
  const rad = (TICK_ANGLE * Math.PI) / 180;
  const slantPx = Math.min(room / Math.sin(rad), leftRoom / Math.cos(rad));
  return { rotate: true, ...clipToWidth(label, slantPx, TICK_CHAR_PX) };
}
