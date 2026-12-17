/**
 * TICK FITTING — what to do when a category label is wider than its band.
 *
 * A bar chart with fifteen long categories in a narrow panel used to draw
 * every label on top of its neighbours. The fix is a pure decision, made once
 * for the AXIS ({@link slantsLabels}): while every label fits its band they all
 * stay level and whole; once one does not, the whole row is written the way
 * that keeps more of the names, on a slant or level, and a label that still
 * does not fit is cut with an ellipsis (the full text goes in a `<title>` so
 * hover still names it). No name loses a letter because its neighbour is long.
 * Where the bands are too narrow to write every name, every second or third one
 * is written ({@link namesEvery}).
 * The chart asks the same question of its value labels and simply omits them
 * all when one would collide — a number that cannot be read is worse than none.
 */
import type { AxisTick } from '../primitives/Axis.js';
import { TICK_SLANT_DEG, TICK_SLANT_DROP, bandCentre, clipToWidth } from '../primitives/scales.js';

/** Pixels one tick character occupies (`.vzf-tick` is 10px monospace ≈ 6px advance). */
export const TICK_CHAR_PX = 6;
/** Pixels one value-label character occupies (`.vzf-barval` is 11px monospace ≈ 6.6px advance). */
export const VALUE_CHAR_PX = 6.6;
/** The slant, in degrees, for labels that do not fit level (`TICK_SLANT_DEG`, the tick rules' one number). */
export const TICK_ANGLE = TICK_SLANT_DEG;
/** Extra bottom room a slanted row takes (the plot gives it up). */
const SLANT_PAD = 40;
/** Bottom pixels kept for the axis label, beneath the names. */
export const AXIS_LABEL_ROOM = 24;
/** The plot height a slant may never take a chart below. */
export const MIN_PLOT = 40;

export interface TickFit {
  /** Draw the label on the slant (anchored at its end) rather than level. */
  readonly rotate: boolean;
  /** The text to draw — the label, or its head plus an ellipsis. */
  readonly text: string;
  /** True when `text` is not the whole label. */
  readonly clipped: boolean;
}

/** One row of names: how wide a band is, where the first one starts, and the room a slant has beneath the axis. */
export interface NamesRow {
  readonly band: number;
  readonly from: number;
  readonly room: number;
}

/** Fit in units of unscaled text. Keep the original band centers for drawing. */
function textRoom(row: NamesRow, scale: number): NamesRow {
  return { band: row.band / scale, from: row.from / scale, room: row.room / scale };
}

/** Whether `text` fits inside `band` pixels (at tick size unless `charPx` says otherwise). */
export function fitsBand(text: string, band: number, charPx: number = TICK_CHAR_PX): boolean {
  return text.length * charPx <= band;
}

/**
 * The pixels of a label the slant holds at tick `i`: the room beneath the axis
 * and the room to the drawing's left edge, both read along the slant. A slanted
 * label runs down AND left, so the first tick has the least room.
 */
function slantHolds({ band, from, room }: NamesRow, i: number): number {
  const rad = (TICK_ANGLE * Math.PI) / 180;
  return Math.min(room / Math.sin(rad), bandCentre(from, band, i) / Math.cos(rad));
}

/**
 * The least room between two written names. Level, it is a cut label: one letter and the ellipsis. On the
 * slant it sets two lines 7.7px apart, the height of the tallest letter of a tick (a tail, as in "g", may still
 * touch the line below).
 */
const CUT_LABEL_PX = 2 * TICK_CHAR_PX;

/**
 * The room a level label is cut to: its band, less one character, so two cut neighbours do not run together
 * (Highcharts' label `padding`). A band under {@link CUT_LABEL_PX} has no such room, so no row is cut level there.
 */
const levelHolds = ({ band }: NamesRow): number => band - TICK_CHAR_PX;

/** How many letters of a label `px` pixels show, as {@link clipToWidth} cuts it: by its length alone, so a row is read once, not drawn twice. */
function lettersIn(label: string, px: number): number {
  const held = Math.max(1, Math.floor(px / TICK_CHAR_PX));
  return label.length <= held ? label.length : Math.max(1, held - 1);
}

/**
 * Does an axis write its labels on the slant? All of them, or none: a chart
 * library turns an axis, never one name on it (Vega-Lite, Highcharts, Plotly).
 * The row turns when some label is wider than its band and the slant shows more
 * letters of the row than its bands do. Over wide bands, or beneath a short
 * chart, it shows fewer, so there the row stays level and a long label is cut
 * to its band (Highcharts stops turning a row at a fixed 80 px, its
 * `autoRotationLimit`). Nor does a row turn where the slant would cut a label
 * its own band holds. Where the bands are too narrow for even a cut label the
 * row turns, and writes as many of its names as have room ({@link namesEvery}).
 */
export function slantsLabels(labels: readonly string[], box: NamesRow, scale = 1): boolean {
  const row = textRoom(box, scale);
  let gained = 0;
  let cut = false;
  for (const [i, label] of labels.entries()) {
    const held = slantHolds(row, i);
    if (!fitsBand(label, row.band)) {
      cut = true;
      gained += lettersIn(label, held) - lettersIn(label, levelHolds(row));
    } else if (lettersIn(label, held) < label.length) return false;
  }
  return gained > 0 || (cut && row.band < CUT_LABEL_PX);
}

/**
 * Which names of a row are written: every one (1), or every second, third … from the first, so that no name
 * runs through the next. A slanted row over bands under {@link CUT_LABEL_PX} leaves some out (Highcharts' label
 * `step`, ECharts' `axisLabel.interval`); a level row never does, as it is only written where each name has its
 * band. A mark whose name is left out still says it on hover and in its accessible name.
 */
export const namesEvery = (slanted: boolean, { band }: NamesRow): number => (slanted ? Math.ceil(CUT_LABEL_PX / band) : 1);

/**
 * Write label `i` of a row the way its axis does ({@link slantsLabels}): on the
 * slant, cut to what it holds there, or level, cut to its band. Nothing where the
 * row leaves that name out ({@link namesEvery}).
 */
export function fitTick(label: string, slanted: boolean, box: NamesRow, i: number, scale = 1): TickFit | undefined {
  const row = textRoom(box, scale);
  if (i % namesEvery(slanted, row) !== 0) return undefined;
  if (slanted) return { rotate: true, ...clipToWidth(label, slantHolds(row, i), TICK_CHAR_PX) };
  if (fitsBand(label, row.band)) return { rotate: false, text: label, clipped: false };
  return { rotate: false, ...clipToWidth(label, levelHolds(row), TICK_CHAR_PX) };
}

/** A row as the axis part draws it (`Axis`): one tick at the centre of each band whose name is written, with the whole name kept for hover where it is cut. */
export function namesTicks(labels: readonly string[], slanted: boolean, row: NamesRow, scale = 1): readonly AxisTick[] {
  return labels.flatMap((label, i) => {
    const fit = fitTick(label, slanted, row, i, scale);
    return fit === undefined ? [] : [{ position: bandCentre(row.from, row.band, i), label: fit.text, ...(fit.rotate ? { slanted: true } : {}), ...(fit.clipped ? { title: label } : {}) }];
  });
}

/** What a chart knows of its box before its names are laid out: its own bottom margin, its height, and where its plot starts. */
export interface NamesBox {
  readonly band: number;
  readonly from: number;
  readonly pad: number;
  readonly height: number;
  readonly top: number;
}

/**
 * A CHART'S BOTTOM MARGIN AND THE ROW OF NAMES IN IT, one law for every chart
 * that draws its own (`VizBar`, `VizLine`). A level row stands in the chart's
 * own margin. A slanted one takes {@link SLANT_PAD} more from the plot, never
 * leaving it under {@link MIN_PLOT}: a short chart can give less, and the row
 * turns only if what it gives is enough ({@link slantsLabels}).
 */
export function namesMargin(labels: readonly string[], { band, from, pad, height, top }: NamesBox, scale = 1): { readonly bottom: number; readonly slanted: boolean; readonly row: NamesRow } {
  const slant = Math.min(pad + SLANT_PAD, Math.max(pad, height - top - MIN_PLOT));
  const row = { band, from, room: Math.max(0, slant - TICK_SLANT_DROP - AXIS_LABEL_ROOM * scale) };
  const slanted = slantsLabels(labels, row, scale);
  return { bottom: slanted ? slant : pad, slanted, row };
}
