import { numberText } from '../amount.js';
import { type ChartDomain, domainOr, countSpan } from './domain.js';
import { type ScaleKind, logDomain } from './log.js';

/**
 * THE WORDS FOR WHAT A TRANSFORM COULD NOT PLACE — the sentence the library's
 * fold points at (`src/encoding/frame.ts`, `quantitative`), because the CHART
 * is where a reader meets the number: it is the picture the marks are missing
 * from.
 *
 * Returned WITH its leading separator and empty for nothing excluded, so a
 * chart appends it to the accessible name it already builds in one expression
 * and a chart with no transform is byte-identical to the one that existed
 * before this key.
 */
export function excludedNote(n: number): string {
  if (!(n > 0)) return '';
  return ` — ${numberText(n)} ${n === 1 ? 'value is' : 'values are'} not drawn: a logarithmic axis has no place for zero or a negative number`;
}

/**
 * The words for values a DATE axis cannot place, counted and never drawn as a guess: text that names no
 * moment by the one reader of a date cell ({@link epochOf}), such as `Jan 5 2020` or `2024-02-30`. Said in
 * the words a row door says the same row in (`cannot be placed as a date`, `../contract/marks/words.ts`), and
 * in {@link excludedNote}'s shape. Empty when there are none.
 */
export function undatedNote(n: number): string {
  if (!(n > 0)) return '';
  return ` — ${numberText(n)} ${n === 1 ? 'value is not drawn: it' : 'values are not drawn: they'} cannot be placed as a date (an ISO 8601 date such as 2020-01-05)`;
}

/**
 * The note a line adds for points whose x cell is MISSING (`null` or
 * `undefined`, the doors' `isNoValue`), in the doors' words: they have no value
 * to draw, which is not a date the chart cannot read. Empty when there are none.
 */
export function noValueNote(n: number): string {
  if (!(n > 0)) return '';
  return ` — ${numberText(n)} ${n === 1 ? 'point is not drawn: it has' : 'points are not drawn: they have'} no value to draw`;
}

/** What {@link outsideNotes} is asked about one axis: its name for the sentence, the pair it was GIVEN, and the values it places. */
export interface OutsideAsk {
  /** The channel as a reader knows it (`'x'`, `'y'`) — it is quoted in the sentence. */
  readonly channel: string;
  /** `ChartDomain.x` / `.y` — the pair the chart was GIVEN, or nothing where it drew its own extent. */
  readonly given: readonly [number, number] | undefined;
  /**
   * The values this axis places, as the chart holds them. A non-finite cell is an ABSENCE, not a value
   * outside an extent, and is not counted. A mark with WIDTH along the axis (a histogram bin, a heat-map
   * column, a box with its whiskers) is its two ends, and reaches outside when either end does.
   */
  readonly values: readonly (number | readonly [number, number])[];
  /**
   * THE CHART WAS NOT TOLD THIS SPAN WAS DECLARED. A `ChartDomain` pair is declared bounds or a span a
   * frame folded (or widened), and `ChartDomain.declared` says which ({@link declaredOn}). A fold is
   * not always a union that holds every mark: it is taken over one bound column, and a fold that
   * reads a cell differently from the chart leaves that mark outside. So for a pair not known to be
   * declared the sentence says only what is true either way, the span the axis was GIVEN, and blames
   * nobody.
   *
   * A MARK WITH WIDTH ALWAYS GETS THIS SENTENCE, declared or not, as a count does. Its ends are not
   * data: a bin's edge and a column's edge are the binning's choice, and a box reaches as far as its
   * farthest outlier while the box itself may stand inside. "Either the bounds are wrong or the data
   * is" would blame the data for an edge nobody measured. "Reaches outside the span" is true.
   * Absent, for an ask of plain values that is not a count = the sentence for DECLARED bounds
   * ("declared bounds … either they are wrong or this data is"), which a chart asks for only where it
   * was told the pair is a declaration
   * (`ChartDomain.declared`, {@link declaredOn}).
   */
  readonly undeclared?: true;
  /** The curve the axis is drawn on. On a logarithmic one a flat declared pair is a decade either side, as it is drawn (`logDomain`), not one either side. */
  readonly kind?: ScaleKind;
  /**
   * This axis is a COUNT, read from zero: it is drawn on {@link countSpan} of the pair it was given
   * (zero up to the ceiling), so a mark is outside only above the ceiling, and where the given pair
   * is not that span the sentence names both. A count axis always says the sentence that blames
   * nobody ({@link OutsideAsk.undeclared}), asked for or not.
   */
  readonly count?: true;
  /** What one mark on this axis is called, singular then plural. Absent = `['value', 'values']`. */
  readonly noun?: readonly [string, string];
  /** How a bound is written in the sentence (a date axis holds epoch milliseconds, and says days). Absent = the number. */
  readonly format?: (bound: number) => string;
}

/** Was the pair a chart was handed for this axis DECLARED (`ChartDomain.declared`)? Absent reads as no. */
export function declaredOn(domain: ChartDomain | undefined, axis: 'x' | 'y'): boolean {
  return domain?.declared?.[axis] === true;
}

/**
 * THE WORDS FOR A VALUE OUTSIDE THE AXIS IT WAS DECLARED ON — owned here beside
 * {@link excludedNote} because the two are one register: a thing the chart was
 * asked to draw and cannot show honestly, COUNTED AND SAID rather than dropped
 * in silence.
 *
 * A DECLARED EXTENT SAYS WHAT THE QUANTITY CAN BE (`ChannelResolution.bounds`,
 * `vizfootprint/def`) — a torsion angle is −180…180, a percentage 0…100, a
 * probability 0…1. So a value outside it is not a drawing problem, it is a
 * CLAIM problem: either the data is wrong or the declaration is, and the reader
 * is the only person who can tell which. Nothing is hidden — the mark is still
 * placed at its true position, the same law the band axis keeps — but a mark
 * past the plot edge is invisible, so the count is the only thing that says it
 * is there.
 *
 * ONLY FOR AN AXIS THE CHART WAS GIVEN, and only for a pair a linear scale can
 * be read from ({@link domainOr}'s own guard, asked here so the two can never
 * drift about which pair was actually drawn on): a chart drawing its OWN extent
 * has nothing outside it by construction. The first sentence was written on the
 * belief that a frame's fold is a union over the layers' rows, so a count above
 * zero means a DECLARATION. That does not always hold (see
 * {@link OutsideAsk.undeclared}), so a chart asks for it only where it was told
 * the pair is declared ({@link declaredOn}), and otherwise for the second
 * sentence, which names the span the axis was given and blames nobody.
 *
 * Bare sentences, in the order the axes were asked and empty for a chart with
 * nothing outside — the caller appends them exactly as it appends the zero
 * guide's (`zeroGuideNotes`, `./zeroGuide.ts`), so a chart with no declared
 * extent is byte-identical to the one that existed before this key.
 */
export function outsideNotes(asks: readonly OutsideAsk[]): readonly string[] {
  return asks.flatMap((ask) => {
    if (ask.given === undefined || !ask.given.every((bound) => Number.isFinite(bound))) return [];
    // counted against the bounds AS THE AXIS DRAWS THEM, so what is counted as outside is what stands
    // outside the plot. Those can differ from the pair that was declared: on a logarithmic axis (a flat
    // pair is a decade either side; a low bound a logarithm cannot take is lifted) and on a count axis
    // (read from zero, whatever low end was given). Then the sentence names both. In the FIRST
    // sentence the words "declared bounds" are followed by the pair that was declared, in order (a
    // LINEAR flat pair is still printed widened by one each side, as it always was).
    const linear = domainOr(ask.given, ask.given);
    const said = ask.kind === 'log' ? domainOr(ask.given, ask.given, 'log') : linear;
    const [lo, hi] = ask.count === true ? countSpan(ask.given, ask.given) : ask.kind === 'log' ? logDomain(...said) : linear;
    const beyond = (v: number): boolean => Number.isFinite(v) && (v < lo || v > hi);
    const n = ask.values.filter((v) => (typeof v === 'number' ? beyond(v) : beyond(v[0]) || beyond(v[1]))).length;
    if (n === 0) return [];
    const write = ask.format ?? String;
    const [one, many] = ask.noun ?? ['value', 'values'];
    // a count axis and a mark with width always say the second sentence, declared or not (see `OutsideAsk.undeclared`)
    const wide = ask.values.some((v) => typeof v !== 'number');
    if (ask.undeclared === true || ask.count === true || wide) {
      // the pair AS GIVEN, then the pair as drawn where they differ: a count from zero, a logarithmic
      // axis, or a flat or backwards pair the axis had to open or put in order. The REASON is said only
      // where it is the whole reason. A pair merely put in order is the same span, whatever the axis.
      // "Read from zero" explains a low end moved to zero and nothing else: a ceiling that moved (a
      // flat pair opened, a ceiling lifted to one) is not zero's doing, so then no reason is given.
      const [low, high] = [Math.min(...ask.given), Math.max(...ask.given)];
      const reason = ask.count === true ? (low !== lo && high === hi ? ' because a count is read from zero' : '') : ask.kind === 'log' && (low !== lo || high !== hi) ? ' on a logarithmic axis' : '';
      const opened = ask.given[0] === lo && ask.given[1] === hi ? '' : `, drawn as [${write(lo)}, ${write(hi)}]${reason}`;
      const reach = wide ? (n === 1 ? `${one} that reaches` : `${many} that reach`) : n === 1 ? one : many;
      return [`${ask.channel} has ${numberText(n)} ${reach} outside the span this axis was given [${write(ask.given[0])}, ${write(ask.given[1])}]${opened}`];
    }
    const drawn = said[0] === lo && said[1] === hi ? '' : `, drawn as [${write(lo)}, ${write(hi)}] on a logarithmic axis`;
    return [`${ask.channel} has ${numberText(n)} ${n === 1 ? one : many} outside its declared bounds [${write(said[0])}, ${write(said[1])}]${drawn} — bounds say what the quantity CAN be, so either they are wrong or this data is`];
  });
}
