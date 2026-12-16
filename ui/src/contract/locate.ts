/**
 * THE LOCATE PORT — a host asks a drawn chart where something is on screen,
 * and the chart answers from its own scales.
 *
 * Who asks: a guided tour, an annotation a host places, a replay or an
 * on-screen pointer that shows an act where it happens, a test. Before this
 * port each chart's scales were private, so such a host could only read the
 * drawn marks back out of the page and guess the scale from them.
 *
 * THE CONVENTION. A question is answered the way ECharts answers
 * `chart.convertToPixel({ xAxisIndex: 0 }, value)` and Observable Plot answers
 * `plot.scale('x').apply(value)`: the chart's own scale is applied to a data
 * value at the moment of asking. Nothing is computed ahead of the question and
 * nothing is kept for it, so a chart that is never asked does no work for it.
 *
 * HOW A HOST REACHES A CHART. The same prop pattern as the hover port: the host
 * makes one port (`locatePort()`), hands it to a chart (`locate={port}`), and
 * asks it (`port.locate(question)`). The drawn chart attaches its answerer when
 * it mounts and detaches it when it unmounts. A renderer or layer adapter that
 * draws its own marks may answer through the same port with `attach`.
 *
 * COORDINATES. Every place is in VIEWPORT CSS PIXELS, the space
 * `Element.getBoundingClientRect()` and `MouseEvent.clientX`/`clientY` use:
 * the origin is the top-left corner of the browser window, x grows rightwards
 * and y downwards. A host needs no knowledge of the chart's SVG offset, its
 * viewBox or its scroll position. A place is read when it is asked: after the
 * page scrolls or the chart resizes, ask again.
 *
 * NEVER A GUESS. When the chart cannot answer exactly, the answer is "no place"
 * with a reason from {@link NoPlaceReason} and a sentence that names what is
 * missing. A value outside the scale's domain is not clamped to its edge, and a
 * mark that is not drawn (left out, or in a slice not drawn yet) has no box.
 *
 * A PURE READ. Asking never moves anything: no scroll, no focus, no redraw.
 * A tour, an annotation or an agent tool that asks where a mark is leaves the
 * person's page as it was, and a question asked twice in a row is answered
 * from the same page. A mark that is drawn but scrolled out of the chart's own
 * view (a table row above or below its frame) is `scrolled-out`, never a place
 * nobody can see.
 *
 * BRINGING A MARK INTO VIEW is one separate, named step: `port.reveal(question)`.
 * It is the only thing on this port that moves anything, and only the chart's
 * own view (a table scrolls its frame so the row shows; a chart with nothing
 * to scroll does nothing). The on-screen pointer calls it once, before its
 * first ask of an act, never at the press: a person who scrolls while the
 * pointer glides is told the place moved, not scrolled back.
 *
 * WHAT IT DOES NOT ANSWER. Whether the place can be SEEN (inside the window,
 * not covered by another element) is not the chart's question: ask
 * `seenAt(element, point)` (`../onScreen`).
 */
import { quote } from 'vizfootprint/def';
import type { ScreenBar } from './screenBar.js';
export { copyBar, invalidRows, text, type ScreenBar } from './screenBar.js';

/** The two position channels on screen: `x` runs across, `y` runs down the page. */
export type LocateChannel = 'x' | 'y';

/**
 * A data value as the chart's scale holds it: a number on a numeric axis, an
 * ISO date string or an epoch in milliseconds on a date axis, a category's name
 * on a band.
 */
export type LocateValue = number | string;

/** A mark, named the way the chart names it. */
export type MarkName =
  /** The first drawn mark that stands for this row id (the id the hover port speaks: a datum's `rowIds`, a table row's id field). */
  | { readonly by: 'row'; readonly id: string }
  /** A bar's band, by its category; with `field`, only on a chart whose band shows that field. */
  | { readonly by: 'category'; readonly category: string; readonly field?: string }
  /** A histogram bin, by its lower edge `x0` as the chart was given it. */
  | { readonly by: 'bin'; readonly x0: number | string }
  /**
   * A cell of a chart drawn on two channels (a heatmap's cell), by what it holds on each: one value (a category,
   * a number), or a range `[from, to]` (an array is a range, the record's own rule for a cell's side). With
   * `xField` / `yField`, only on a chart whose channel shows that field. A chart answers it only where one drawn
   * cell holds exactly that: a range that spans several cells, or part of one, has no one cell to press.
   */
  | { readonly by: 'cell'; readonly x: LocateValue | readonly [LocateValue, LocateValue]; readonly y: LocateValue | readonly [LocateValue, LocateValue]; readonly xField?: string; readonly yField?: string };

/**
 * What a host may ask. One closed union: a chart answers each kind or says it does not.
 *
 * A RECORDED PLACE IS TRUE ONLY ON THE VIEW IT WAS MADE ON. A range brushed on
 * `x` while `x` showed `price` means nothing once `x` shows `weight`: the same
 * numbers would be found where the act never was. So a value or a range may
 * name the `field` it is a value of (a box and a cell name one per channel,
 * `xField` and `yField`), and a chart whose channel shows another
 * field (or does not say which it shows) answers `other-field`. A question
 * without `field` is answered from the channel, whatever it shows.
 */
export type LocateQuestion =
  /** A value on one channel → a position. */
  | { readonly kind: 'value'; readonly channel: LocateChannel; readonly value: LocateValue; readonly field?: string }
  /** A range on one channel → a box spanning the range along the channel and the whole plot across it. */
  | { readonly kind: 'range'; readonly channel: LocateChannel; readonly from: LocateValue; readonly to: LocateValue; readonly field?: string }
  /** A range on each channel → the box they make; with `xField` / `yField`, only where each channel shows that field. */
  | { readonly kind: 'box'; readonly x: readonly [LocateValue, LocateValue]; readonly y: readonly [LocateValue, LocateValue]; readonly xField?: string; readonly yField?: string }
  /** A mark → its own box. */
  | { readonly kind: 'mark'; readonly mark: MarkName };

/** A point in viewport CSS pixels. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** An axis-aligned box in viewport CSS pixels, as `getBoundingClientRect` gives one. */
export interface ScreenBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Why there is no place. A small closed set of plain names:
 *
 * - `not-mounted` — no chart is answering this port (none was given it, or it unmounted).
 * - `no-plot` — the chart is mounted but draws no plot (it was refused, for room or otherwise).
 * - `not-laid-out` — the chart takes no room on the page (hidden, detached, or of no size).
 * - `not-answered` — this chart does not answer that kind of question.
 * - `no-scale` — this chart draws no scale on that channel.
 * - `not-placeable` — the scale cannot place that value (the wrong type, not a finite number, or not above zero on a logarithmic axis).
 * - `outside-domain` — the value lies outside the scale's domain, or the category is not on the band.
 * - `no-mark` — this chart holds no such mark.
 * - `not-drawn` — this chart holds the mark but did not draw it (its axis could not place it, or a window left it out).
 * - `not-drawn-yet` — the mark is in a slice that is not drawn yet.
 * - `other-field` — the question names a field, and the channel (or the band) shows another one, or does not say which it shows.
 * - `scrolled-out` — the mark is drawn, but the chart's own view is scrolled so that no part of it shows (`reveal` brings it in).
 */
export type NoPlaceReason = 'not-mounted' | 'no-plot' | 'not-laid-out' | 'not-answered' | 'no-scale' | 'not-placeable' | 'outside-domain' | 'no-mark' | 'not-drawn' | 'not-drawn-yet' | 'other-field' | 'scrolled-out';

/** Every reason, in the order the type lists them. */
export const NO_PLACE_REASONS: readonly NoPlaceReason[] = ['not-mounted', 'no-plot', 'not-laid-out', 'not-answered', 'no-scale', 'not-placeable', 'outside-domain', 'no-mark', 'not-drawn', 'not-drawn-yet', 'other-field', 'scrolled-out'];

/** The answer. */
export type Place =
  | { readonly found: true; readonly kind: 'position'; readonly point: ScreenPoint }
  | { readonly found: true; readonly kind: 'box'; readonly box: ScreenBox }
  | { readonly found: false; readonly reason: NoPlaceReason; readonly words: string };

/** A chart's answerer: one question in, one place out. It reads the page and never moves anything. */
export type Locator = (question: LocateQuestion) => Place;

/** A chart's revealer: scrolls the chart's own view so the asked mark shows, and nothing else. */
export type Revealer = (question: LocateQuestion) => void;

/** The port a host hands a chart (`locate={port}`) and asks. */
export interface LocatePort {
  /** Where is this on screen? Answered by the chart attached now; `not-mounted` when none is. A pure read: it moves nothing. A place found never holds a number that is not finite. */
  locate(question: LocateQuestion): Place;
  /**
   * Bring the asked mark into the chart's own view (a table scrolls its frame
   * vertically to the row), if the chart attached now has anything to scroll;
   * otherwise nothing happens. The one step on this port that moves anything.
   * Optional, so a host's own port without it still serves: a pointer then
   * reveals nothing.
   */
  reveal?(question: LocateQuestion): void;
  /**
   * The chart's side: attach an answerer (and, for a chart with a view of its
   * own to scroll, a revealer) and get back the function that detaches them.
   * The last one attached answers; detaching one that a later one replaced
   * changes nothing.
   */
  attach(locator: Locator, revealer?: Revealer): () => void;
}

/** Whether every number in a found place is finite. */
const finite = (place: Place): boolean =>
  !place.found || (place.kind === 'position' ? [place.point.x, place.point.y] : [place.box.left, place.box.top, place.box.width, place.box.height]).every(Number.isFinite);

/** Whether an answerer handed back a place at all: one written before a kind of question existed may hand back nothing for it. */
const isPlace = (place: unknown): place is Place => typeof place === 'object' && place !== null && typeof (place as { readonly found?: unknown }).found === 'boolean';

/**
 * THE ONE EXIT. Every answer leaves through here, so no answerer (a built-in
 * chart, a layer adapter, a custom renderer) can hand a host a place holding
 * NaN or an infinity: such a place is no place. A mark is then `not-drawn`
 * (it was drawn at no place); a value is `not-placeable`. An answerer that
 * hands back no place at all (one written before the question's kind
 * existed) has not answered it: `not-answered`.
 */
function served(question: LocateQuestion, place: Place): Place {
  if (!isPlace(place)) return noPlace(question, 'not-answered');
  return finite(place) ? place : noPlace(question, question.kind === 'mark' ? 'not-drawn' : 'not-placeable');
}

/** A new port, answered by no chart until one attaches. */
export function locatePort(): LocatePort {
  let current: { readonly locator: Locator; readonly revealer: Revealer | undefined } | undefined;
  return {
    locate: (question) => (current === undefined ? noPlace(question, 'not-mounted') : served(question, current.locator(question))),
    reveal: (question) => current?.revealer?.(question),
    attach: (locator, revealer) => {
      const attached = { locator, revealer };
      current = attached;
      return () => {
        if (current === attached) current = undefined;
      };
    },
  };
}

const BECAUSE: Readonly<Record<NoPlaceReason, string>> = {
  'not-mounted': 'no chart is answering this port',
  'no-plot': 'the chart draws no plot',
  'not-laid-out': 'the chart takes no room on the page',
  'not-answered': 'this chart does not answer that question',
  'no-scale': 'this chart draws no scale on that channel',
  'not-placeable': 'the scale cannot place that value',
  'outside-domain': "the value lies outside the scale's domain",
  'no-mark': 'this chart holds no such mark',
  'not-drawn': 'this chart holds the mark but did not draw it',
  'not-drawn-yet': 'the mark is not drawn yet',
  'other-field': 'the chart does not show that field there',
  'scrolled-out': "the mark is scrolled out of the chart's view",
};

/** A value as a sentence prints it: a number as it is, outside text quoted by the library's one rule (`quote`: invisible and direction characters escaped, a long text cut with its length said). */
const said = (value: LocateValue): string => (typeof value === 'string' ? quote(value) : String(value));

/** ` of "price"` for a question that names its field, nothing for one that does not. */
const ofField = (field: string | undefined): string => (field === undefined ? '' : ` of ${quote(field)}`);

/** One side of a box or a cell: `0 to 50` for a range, `"Formal"` for one value. */
const sideWords = (side: LocateValue | readonly [LocateValue, LocateValue]): string => (Array.isArray(side) ? `${said(side[0])} to ${said(side[1])}` : said(side as LocateValue));

/** The asked thing, in words: `the x value 3`, `the x range 1 to 2 of "price"`, `the row "r7"`. */
export function questionWords(question: LocateQuestion): string {
  switch (question.kind) {
    case 'value':
      return `the ${question.channel} value ${said(question.value)}${ofField(question.field)}`;
    case 'range':
      return `the ${question.channel} range ${said(question.from)} to ${said(question.to)}${ofField(question.field)}`;
    case 'box':
      return `the box x ${sideWords(question.x)}${ofField(question.xField)}, y ${sideWords(question.y)}${ofField(question.yField)}`;
    case 'mark': {
      const { mark } = question;
      switch (mark.by) {
        case 'row':
          return `the row ${said(mark.id)}`;
        case 'category':
          return `the category ${said(mark.category)}${ofField(mark.field)}`;
        case 'bin':
          return `the bin from ${said(mark.x0)}`;
        case 'cell':
          return `the cell x ${sideWords(mark.x)}${ofField(mark.xField)}, y ${sideWords(mark.y)}${ofField(mark.yField)}`;
        default:
          // a question built outside the type (plain JavaScript, or a newer host) names a kind this library does not know
          return `the mark named by ${quote(String((mark as { readonly by?: unknown }).by))}`;
      }
    }
  }
}

/** "No place", with the sentence that names what is missing. */
export function noPlace(question: LocateQuestion, reason: NoPlaceReason): Place {
  return { found: false, reason, words: `${questionWords(question)} has no place on screen: ${BECAUSE[reason]}.` };
}

/** The most bars one screen read can describe across all its charts. */
export const MAX_BARS = 24;
/** Host-side validation bound. One tool response still contains at most 24 marks. */
export { available, copyDrawnMark, markRefs, MAX_SCREEN_ROWS, validateElements, type Datum } from '../charts/locate/markRefs.js';
export { attachHighcharts, type HighchartsBars } from '../charts/locate/highcharts.js';
export { attachVisx, type VisxBars } from '../charts/locate/visx.js';

/** One committed chart, with its own element and the very locator that knows its scales. */
export interface BarFrame {
  readonly viewId: string;
  readonly field: string;
  readonly element: SVGSVGElement;
  readonly locate: Locator;
  readonly bars: readonly ScreenBar[] | 'ambiguous' | 'unsupported' | 'context_too_large';
  readonly omitted: number;
}

/** An opt-in connection to one mounted bar chart. The cleanup belongs to that mount. */
export interface BarScreen {
  /** The owner accepts bounded single-chart reads on denser screens. */
  readonly pages?: boolean;
  /** The chart has committed a render. A transient cue may now be out of date. */
  changed?(): void;
  attach(read: () => BarFrame | undefined): () => void;
}

/** A value the renderer drew. The key and DOM reference are private to the host. */
export interface ScreenMark extends ScreenBar {
  readonly key: string;
  readonly element: Element;
  /** Private numeric interval of a histogram hit column. Never part of a tool result. */
  readonly numericBin?: readonly [number, number];
}

/** The current committed marks within one registered chart or layer. */
export interface MarkFrame {
  readonly element: Element;
  readonly marks: readonly ScreenMark[] | 'ambiguous' | 'unsupported' | 'context_too_large';
  readonly omitted: number;
}

/** Attach once per mount. Notify after a redraw and detach at unmount. */
export interface MarkScreen {
  changed?(): void;
  attach(read: () => MarkFrame | undefined): () => void;
}
