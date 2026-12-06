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
 * the view's size (`viewRoom.tsx`). Every size is judged on the layout that will draw: the chart's own
 * (`ChartRoom.layoutAt`, its margins, key, legend and notices at that size) inside the view's (its
 * warning list counting the entries the chart keeps when it draws, never the refusal's own line, which
 * goes once the size is met). The sentence names only a side that is short: the least width first, then
 * the least height at that width. So the size named draws, one pixel less on a named side does not,
 * and a side not named already had room.
 */
import { TICK_GAP_PX, TICK_LINE_PX } from '../../primitives/scales.js';
import type { Size, ViewRoom } from './viewRoom.js';

/** The least length a plot may have along either axis: two lines of tick label and the gap the axes keep between them. */
export const MIN_PLOT_LENGTH = 2 * TICK_LINE_PX + TICK_GAP_PX;

/** The largest size the search for the size that draws will name: past it, the chart says what it needs is more than this. */
const LARGEST = 1 << 20;

/** A chart's plot as this owner asks about it: its own layout at any size, and the labels it fits along each axis. */
export interface ChartRoom {
  /**
   * The chart's plot when it is drawn at `size`, and the entries its notices add to the warning list
   * above it there (`useMarkWarnings` · `linesAt`): the chart's own layout, so a margin, key, legend or
   * notice that comes, goes or grows with the size is counted.
   */
  readonly layoutAt: (size: Size) => { readonly plot: Size; readonly entries: number };
  /** Do the labels the chart draws along an axis keep their gap on a plot this long? Absent: it draws no labels it fits along that axis. */
  readonly labelsFit?: { readonly width?: (length: number) => boolean; readonly height?: (length: number) => boolean };
}

/** Has an axis room along a plot this long? */
function fits(room: ChartRoom, axis: 'width' | 'height', length: number): boolean {
  return length >= MIN_PLOT_LENGTH && (room.labelsFit?.[axis]?.(length) ?? true);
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

/** How many rounds the chart's notices and the view's list may take to agree on a size before the last answer stands. */
const SETTLE_ROUNDS = 4;

/**
 * The chart's plot when the HOST's size is `view`, on the layout that will draw: the view hands the chart
 * its size given the entries the chart keeps in the list, and the chart's notices at that size say how
 * many entries those are (they depend on the width, through a crowded-marks sentence, not on the list's
 * room). Settles in a round or two; the refusal's own line is never counted.
 */
function plotAt(room: ChartRoom, host: ViewRoom, view: Size): Size {
  let entries = 0;
  let layout = room.layoutAt(host.chartAt(view, entries));
  for (let round = 1; round < SETTLE_ROUNDS && layout.entries !== entries; round++) {
    entries = layout.entries;
    layout = room.layoutAt(host.chartAt(view, entries));
  }
  return layout.plot;
}

/**
 * The sentence a chart is refused with when its plot lacks room on the layout that will draw, or
 * `undefined` when it has room (the chart then draws). `chart` names the chart (`'histogram'`), `size` is
 * the size it was handed, and `view` the layout it is drawn inside (`useViewRoom`), absent for a chart
 * used directly. The sentence names the host's size and only the sides that are short: the least width
 * at the host's height first, then the least height at that width. A height is said at its width ("at
 * this width", "at that width"), because a wider chart can need less: its notes, key or labels wrap
 * onto fewer lines.
 */
export function plotRoomRefusal(chart: string, size: Size, room: ChartRoom, view?: ViewRoom): string | undefined {
  const host: ViewRoom = view ?? { size, chartAt: (at) => at };
  const given = plotAt(room, host, host.size);
  if (fits(room, 'width', given.width) && fits(room, 'height', given.height)) return undefined;
  const narrow = !fits(room, 'width', given.width);
  const width = narrow ? leastSize((w) => fits(room, 'width', plotAt(room, host, { width: w, height: host.size.height }).width), host.size.width) : host.size.width;
  const short = !fits(room, 'height', plotAt(room, host, { width, height: host.size.height }).height);
  const height = short ? leastSize((h) => fits(room, 'height', plotAt(room, host, { width, height: h }).height), host.size.height) : host.size.height;
  const asks = [...(narrow ? [`a width of at least ${String(width)} px`] : []), ...(short ? [`${narrow ? 'at that width ' : ''}a height of at least ${String(height)} px${narrow ? '' : ' at this width'}`] : [])];
  const missing = narrow && short ? 'small' : narrow ? 'narrow' : 'short';
  return `this ${chart} is ${pixels(host.size.width)} px wide and ${pixels(host.size.height)} px tall, too ${missing} to draw its plot readably — give it ${asks.join(' and ')}.`;
}
