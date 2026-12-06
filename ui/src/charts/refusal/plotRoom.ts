/**
 * IS THERE ROOM TO DRAW A PLOT — the one owner of that question for every chart with a plot box.
 *
 * A chart reserves room around its plot (its margins: axis ticks and label, notes, a key or a legend)
 * and draws its plot in what the height leaves. Given too little height, that is nothing or less than
 * nothing, and a chart that drew anyway put every mark at no height or at a negative one (a browser
 * logs `<rect> attribute height: A negative value is not valid`). So a chart asks this before it draws:
 * a plot shorter than `MIN_PLOT_HEIGHT` is refused in words that name the height needed, through the
 * chart's refusal (`ChartRefusal`), never drawn silently.
 */

/** The fewest pixels a plot may be tall. Below it every mark would be drawn at no height or upside down. */
export const MIN_PLOT_HEIGHT = 1;

/** A pixel count as a reader is told it: whole pixels as they are, a fraction to one decimal, rounded DOWN so a height is never said to be more than it is. */
function pixels(n: number): string {
  return String(Math.floor(n * 10) / 10);
}

/**
 * The sentence a chart is refused with when its `height` leaves its plot less than `MIN_PLOT_HEIGHT`
 * once its margins take `reserved`; `undefined` when the plot has room. `chart` names the chart in the
 * sentence (`'histogram'`). The height it names is the least that draws: the margins do not grow with
 * the height at these sizes, so a chart given it has a plot `MIN_PLOT_HEIGHT` tall or more.
 */
export function plotRoomRefusal(chart: string, height: number, reserved: number): string | undefined {
  if (height - reserved >= MIN_PLOT_HEIGHT) return undefined;
  const given = Number.isFinite(height) ? `is ${pixels(height)} px tall` : `has a height of ${String(height)}`;
  return `this ${chart} ${given}, which leaves its plot no room inside its margins — give it a height of at least ${String(Math.ceil(reserved + MIN_PLOT_HEIGHT))} px.`;
}
