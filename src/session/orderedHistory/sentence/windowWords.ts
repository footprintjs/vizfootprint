/**
 * THE WORDS OF A WINDOW — the one owner, for the record and for the chart.
 *
 * An ACT (`windowWords`, said by the commit log and the act sentences) says
 * what the act ASKED the view to show, which is always true of the act
 * whatever a chart could draw, and that nothing is filtered:
 *
 * | stored window                 | words                                                                       |
 * |-------------------------------|-----------------------------------------------------------------------------|
 * | `{ x }`                       | `asked scatter to show x (price) from 60 to 80; nothing is filtered`         |
 * | `{ x, y }`                    | `asked scatter to show x (price) from 60 to 80 and y (rating) from 2 to 3; nothing is filtered` |
 * | `{}`                          | `asked scatter to show its whole range again; nothing is filtered`          |
 * | `{ x }` with bounds no view takes | `asked trend to show x (day) from 2020-01-01 to 2020-02-30 (not applied: the high end of the x window is "2020-02-30", which is not a date this library reads — …); nothing is filtered` |
 * | a value these words cannot read | `a window on scatter (a value these words cannot say)`                    |
 *
 * A CHART (`windowShownWords`, said by `vizfootprint-ui`'s charts) says the
 * range it draws — `showing x 60 – 80; nothing is filtered` — never "zoomed
 * in": a window wider than the data is not a zoom. It says too when no mark
 * falls inside the window, when a window could not be drawn, and the view's
 * `windowNote`.
 *
 * BOUNDS ARE NEVER SAID AS ONE NUMBER: a number is printed with d3-format's
 * `precisionRound(step, max)` significant digits (enough to tell values one
 * step apart), with the step `hi − lo` ({@link windowBoundWords}); a date is
 * said as written, time and all. Text from outside goes through the caller's
 * {@link Text} strategy, like every other commit's words.
 */
import { LAYOUT_VIEW_PREFIX } from '../../../branches/fold.js';
import { WINDOW_CHANNELS, WINDOW_FIELD, boundsIssue, parseWindow, windowScope, type WindowChannel } from '../../viewWindow.js';
import type { Text } from './commitWords.js';

/** Text exactly as it came (the chip's strategy; `./commitWords.ts` · `asGiven`, spelled here so the two files do not import each other's values). */
const asGiven: Text = (text) => text;

const SCOPE = windowScope('');
const PREFIX = `${LAYOUT_VIEW_PREFIX}${SCOPE}`;

/** The view a commit's id names a window of, or `undefined` when it is not a window commit. */
export function windowViewOf(viewId: unknown, field: unknown): string | undefined {
  if (typeof viewId !== 'string' || field !== WINDOW_FIELD || !viewId.startsWith(PREFIX)) return undefined;
  const view = viewId.slice(PREFIX.length);
  return view.length > 0 ? view : undefined;
}

/** The decimal exponent of a finite non-zero number (d3-format's `exponent`); `-Infinity` for zero. */
function exponentOf(x: number): number {
  const a = Math.abs(x);
  if (a === 0) return Number.NEGATIVE_INFINITY;
  return Number(a.toExponential().split('e')[1]);
}

/** The most significant digits a number is ever printed with: past this a double has no more to say. */
const MOST_DIGITS = 17;

/** d3-format's default precision: a bound written with at most this many significant digits is said as written. */
const DEFAULT_DIGITS = 6;

/** The significant digits of a number as JavaScript writes it (its shortest round-trip spelling). */
function digitsOf(x: number): number {
  return x.toExponential().split('e')[0]!.replace(/[-.]/g, '').length;
}

/** A bound's words, with `about` before them when they do not read back to exactly the bound. */
function exactOr(value: number, words: string): string {
  return Number(words) === value ? words : `about ${words}`;
}

/**
 * The two bounds of a window in words, never one word for two values.
 *
 * Numbers follow d3-format's `precisionRound(step, max)`: with the step
 * `hi − lo` and the larger magnitude `max`, `max(0, exponent(max − step) −
 * exponent(step)) + 1` significant digits tell values one step apart — and
 * never fewer than the larger bound's integer digits, since d3's rule is for
 * ticks that are multiples of the step and a window's bounds are not, nor
 * fewer than a bound as written up to d3-format's default precision (6), so a
 * typed bound is said whole. A word is off its bound by at most half the
 * step. Rounding can still meet at a tie, so the digits grow until the two
 * words differ.
 * Trailing zeros are dropped (d3-format's trim option). Dates are said as written.
 *
 * A ROUNDED BOUND IS NEVER SAID AS EXACT: a number whose words do not read
 * back to exactly its value (`Number(words) !== value`) is said with `about`
 * before it — [1.2345678, 100] is "about 1.23457" and "100" — so a mark at
 * 1.23457 is not read as inside a window that starts above it. A bound that
 * reads back exactly stays bare. The act's words and the chart's words both
 * take the bounds from here.
 */
export function windowBoundWords(lo: number | string, hi: number | string, text: Text = asGiven): readonly [string, string] {
  if (typeof lo !== 'number' || typeof hi !== 'number') {
    return [typeof lo === 'number' ? String(lo) : text(lo), typeof hi === 'number' ? String(hi) : text(hi)];
  }
  const step = Math.abs(hi - lo);
  const max = Math.max(Math.abs(lo), Math.abs(hi));
  // d3's rule reads ticks that are multiples of the step; a window's bounds are not, so the whole part is never rounded
  // away (8 – 12 is never said "8 – 10"): at least the digits of the larger bound's integer part
  const whole = exponentOf(max) + 1; // finite: lo < hi, so the larger magnitude is a finite non-zero number
  const tick = Math.max(0, exponentOf(max - step) - exponentOf(step)) + 1;
  // a bound as short as a person writes one (d3-format's default precision, 6) is said whole: [3, 4.5] is never "3 – 5"
  const written = Math.min(DEFAULT_DIGITS, Math.max(digitsOf(lo), digitsOf(hi)));
  // a step past the largest double (bounds near ±1.8e308 on both sides) has no exponent: the whole part decides
  let digits = Math.min(MOST_DIGITS, Math.max(1, written, whole, Number.isFinite(tick) ? tick : 0));
  // trailing zeros dropped (d3-format's trim option) by reading the digits back; never past the largest double, since the whole part is kept
  const say = (v: number, p: number): string => String(Number(v.toPrecision(p)));
  // the floors above already part any two bounds (3000 generated pairs, `windowWords.test.ts`); this is the law, kept
  // as a loop rather than trusted to that proof: never one word for two values
  /* v8 ignore next */
  while (digits < MOST_DIGITS && say(lo, digits) === say(hi, digits)) digits++;
  return [exactOr(lo, say(lo, digits)), exactOr(hi, say(hi, digits))];
}

/** One channel's window as a chart shows it: `x 60 – 80`. */
export interface ShownChannel {
  readonly channel: WindowChannel;
  readonly lo: number | string;
  readonly hi: number | string;
}

/** What a chart can say about its window: what it draws, what it could not draw, whether any mark falls inside, and the view's note. */
export interface WindowShown {
  readonly shown: readonly ShownChannel[];
  readonly undrawn?: readonly WindowChannel[];
  /** True when the chart draws a window and none of its marks falls inside it. */
  readonly empty?: boolean;
  /** The view's `windowNote`, said as the session served it. */
  readonly note?: string;
}

/**
 * The words a chart says about its window, for the picture and the accessible
 * name alike; `''` when there is nothing to say. Never "zoomed in".
 */
export function windowShownWords(at: WindowShown, text: Text = asGiven): string {
  const parts = at.shown.map(({ channel, lo, hi }) => {
    const [from, to] = windowBoundWords(lo, hi, text);
    return `${channel} ${from} – ${to}`;
  });
  const undrawn = at.undrawn ?? [];
  return [
    parts.length === 0 ? '' : `showing ${parts.join(' and ')}; nothing is filtered`,
    parts.length > 0 && at.empty === true ? 'no mark falls inside this window' : '',
    undrawn.length === 0 ? '' : `a window on ${undrawn.join(' and ')} could not be drawn, so the whole range is shown`,
    at.note === undefined || at.note === '' ? '' : text(at.note),
  ].filter((part) => part !== '').join('; ');
}

/**
 * The words of a window commit, or `undefined` when the commit is not one
 * (its id is not `layout:window:<viewId>` or its prop is not `window`). The
 * view is named by its label when `labels` holds one, else by its id.
 */
export function windowWords(
  c: { readonly viewId?: unknown; readonly field?: unknown; readonly value?: unknown },
  text: Text = asGiven,
  labels?: Readonly<Record<string, string>>,
): string | undefined {
  const say = typeof text === 'function' ? text : asGiven;
  const labelOf = (view: string): string | undefined => (labels !== null && typeof labels === 'object' && typeof labels[view] === 'string' ? labels[view] : undefined);
  return windowSentence(c, say, (view) => say(labelOf(view) ?? view));
}

/**
 * {@link windowWords} with the strategy already chosen and the view's name
 * decided by the caller (the commit log names a labelled chart as it names
 * every chart, `./commitWords.ts` · `commitBody`).
 */
export function windowSentence(
  c: { readonly viewId?: unknown; readonly field?: unknown; readonly value?: unknown },
  say: Text,
  nameOf: (view: string) => string,
): string | undefined {
  const fields = c !== null && typeof c === 'object' ? c : {};
  const view = windowViewOf(fields.viewId, fields.field);
  if (view === undefined) return undefined;
  const named = nameOf(view);
  // not called `window`: `openSession` reaches this module, and refuses a reach for the screen global by that name
  const stored = typeof fields.value === 'string' ? parseWindow(fields.value) : undefined;
  if (stored === undefined) return `a window on ${named} (a value these words cannot say)`;
  const shown = WINDOW_CHANNELS.flatMap((channel) => {
    const entry = stored[channel];
    if (entry === undefined) return [];
    const [from, to] = windowBoundWords(entry.lo, entry.hi, say);
    // bounds no view can take (a hand-landed value) are named in the window door's words, the range's for a date end
    const issue = boundsIssue(channel, entry.lo, entry.hi);
    return [`${channel} (${say(entry.field)}) from ${from} to ${to}${issue === null ? '' : ` (not applied: ${say(issue)})`}`];
  });
  if (shown.length === 0) return `asked ${named} to show its whole range again; nothing is filtered`;
  return `asked ${named} to show ${shown.join(' and ')}; nothing is filtered`;
}
