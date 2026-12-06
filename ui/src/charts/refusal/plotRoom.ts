/**
 * IS THERE ROOM TO DRAW A PLOT READABLY — the one owner of that question for every chart with a plot box.
 *
 * A chart reserves room around its plot (its margins: axis ticks and label, notes, a key or a legend)
 * and draws its plot in what its size leaves. Given too little, that is nothing or less than nothing: a
 * chart that drew anyway put its marks at no size, at a negative one, or mirrored outside the drawing.
 * Given a little more, the plot has a size and its axis labels are drawn on top of each other. So a
 * chart asks this before it draws, along both axes. An axis has room when its plot is at least
 * `MIN_PLOT_LENGTH` long and the labels the chart fits along it (a number or date axis; a band's labels
 * slant and shorten instead, and are not judged) keep the gap the axes keep between
 * labels (`labelsFit`, asked of the chart's own tick rule). Otherwise the chart is refused in words that
 * name what is missing (width, height or both) and the size that draws, through `ChartRefusal`.
 *
 * The sizes it names are the host's: inside a view (a plain view's warning list, a frame's layer box)
 * the view's size, and the least view size whose layout gives the chart room (`viewRoom.tsx`).
 */
import { TICK_GAP_PX, TICK_LINE_PX } from '../../primitives/scales.js';
import type { Size, ViewRoom } from './viewRoom.js';

/** The least length a plot may have along either axis: two lines of tick label and the gap the axes keep between them. */
export const MIN_PLOT_LENGTH = 2 * TICK_LINE_PX + TICK_GAP_PX;

/** The largest size the search for the size that draws will name: past it, the chart says what it needs is more than this. */
const LARGEST = 1 << 20;

/** One axis of a chart, as this owner asks about it. */
export interface AxisRoom {
  /** The plot's length along this axis when the chart is `size` wide (or tall): the chart's own layout, so a margin that grows with the size is counted. */
  readonly plotAt: (size: number) => number;
  /** Do the labels the chart draws along this axis keep their gap on a plot this long? Absent: the chart draws no labels it fits along this axis. */
  readonly labelsFit?: (length: number) => boolean;
}

/** Does this axis have room when the chart is this size along it? */
function roomAt(axis: AxisRoom, size: number): boolean {
  const length = axis.plotAt(size);
  return length >= MIN_PLOT_LENGTH && (axis.labelsFit?.(length) ?? true);
}

/**
 * The least whole size at which `room` holds, searched from `from` upward (the room only grows with
 * the size: a longer plot, and labels further apart). Doubling finds a size with room, then halving
 * finds the least.
 */
function leastSize(room: (size: number) => boolean, from: number): number {
  let lo = Number.isFinite(from) ? Math.max(0, Math.floor(from)) : 0;
  let hi = Math.max(1, lo * 2);
  while (!room(hi)) {
    if (hi >= LARGEST) return LARGEST;
    lo = hi;
    hi *= 2;
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (room(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
}

/** A pixel count as a reader is told it: whole pixels as they are, a fraction to one decimal, rounded DOWN so a size is never said to be more than it is. */
function pixels(n: number): string {
  return Number.isFinite(n) ? String(Math.floor(n * 10) / 10) : String(n);
}

/**
 * The sentence a chart of `size` is refused with when either axis lacks room; `undefined` when both have
 * it. `chart` names the chart in the sentence (`'histogram'`). `view` is the layout the chart is drawn
 * inside (`useViewRoom`), absent for a chart used directly. The sentence names the host's size, and each
 * size it asks for is the least whole size of the host's at which that axis has room (the other side
 * held), found through the same layout, so a view given it draws.
 */
export function plotRoomRefusal(chart: string, size: Size, axes: { readonly width: AxisRoom; readonly height: AxisRoom }, view?: ViewRoom): string | undefined {
  const wide = roomAt(axes.width, size.width);
  const tall = roomAt(axes.height, size.height);
  if (wide && tall) return undefined;
  const host = view ?? { size, chartAt: (at: Size): Size => at };
  const widthDraws = (width: number): boolean => roomAt(axes.width, host.chartAt({ width, height: host.size.height }).width);
  const heightDraws = (height: number): boolean => roomAt(axes.height, host.chartAt({ width: host.size.width, height }).height);
  const asks = [
    ...(wide ? [] : [`a width of at least ${String(leastSize(widthDraws, host.size.width))} px`]),
    ...(tall ? [] : [`a height of at least ${String(leastSize(heightDraws, host.size.height))} px`]),
  ];
  const short = !wide && !tall ? 'small' : wide ? 'short' : 'narrow';
  return `this ${chart} is ${pixels(host.size.width)} px wide and ${pixels(host.size.height)} px tall, too ${short} to draw its plot readably — give it ${asks.join(' and ')}.`;
}
