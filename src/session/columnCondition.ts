/**
 * A CONDITION ON A COLUMN, AS A CHART'S OWN ACT — one rule for every host:
 * the screen's `<ColumnFilter>` (`vizfootprint-ui`), an agent's tool and any
 * headless host read it here, from `vizfootprint/session`, and none of them
 * loads screen code to do it.
 *
 * A person (or an agent) names a column, a comparison and a value, and the
 * condition becomes the `ChartEmission` a chart would emit for it, so it lands
 * through the same door (`emit` on a view address) as a brush or a click, and
 * an agent's `filter` or `select` lands the same record:
 *
 * | comparison    | emission                                   | the record                              |
 * |---------------|--------------------------------------------|-----------------------------------------|
 * | at least v    | interval `[v, null]`                       | `filter`, range `[v, null]`             |
 * | at most v     | interval `[null, v]`                       | `filter`, range `[null, v]`             |
 * | more than v   | interval `[{ exclusive: v }, null]`        | `filter`, range `[{ exclusive: v }, null]` |
 * | less than v   | interval `[null, { exclusive: v }]`        | `filter`, range `[null, { exclusive: v }]` |
 * | between a, b  | interval `[a, b]` (both ends kept)         | `filter`, range `[a, b]`                |
 * |   leaving out an end | that end as `{ exclusive: a }` / `{ exclusive: b }` | `filter`, the same range |
 * | equal to v    | point `v`                                  | `select`, value `v`                     |
 * | not equal to v| match `{ values: [v], exclude: true }`     | `select`, values, exclude               |
 * | one of a, b   | match `{ values: [a, b] }`                 | `select`, values                        |
 * | on the UTC day d (a date) | interval `[d, { exclusive: d + 1 day }]` | `filter`, that range           |
 *
 * WHAT A COLUMN IS OFFERED is read from its declared type, and nothing else is
 * offered: a number takes the bounds, then equal, not equal and one of; a date
 * takes the bounds (ISO-8601 text, which the session compares as the moments
 * they name), then "on the UTC day"; text takes equal, not equal and one of; a
 * true/false column takes equal and not equal; a column of no declared type
 * takes nothing.
 *
 * A NUMBER COMPARES BY VALUE: equal is a point, not equal a match that
 * excludes, one of a match, exactly as on text. `1` and `1.0` are one value,
 * and `-0` is recorded as `0`, so the record never holds a sign no comparison
 * reads.
 *
 * A DATE IS NEVER COMPARED AS TEXT. "On 2026-01-05" is the moments of that UTC
 * day, recorded as the half-open range `['2026-01-05', { exclusive:
 * '2026-01-06' }]`, the one range a date bound already is: a cell is kept when
 * the moment it names (`vizfootprint/data` · `momentOf`) falls on that day, so
 * `2026-01-05T23:59:59Z` is kept, `2026-01-06T00:00:00Z` is not, and
 * `2026-01-05T20:00-05:00` (01:00 UTC on the 6th) is not. Its words are the
 * range's: "from 2026-01-05, before 2026-01-06". The last day a date can name,
 * 9999-12-31, is refused: the day after it cannot be named, so the day has no
 * end to bound it by (a range with no high end would also keep a native
 * moment past it, such as a DuckDB `TIMESTAMP_MS` of 10000-01-01, and would
 * read "at least"). A date is NOT offered not equal or one of: a
 * match compares a cell's own value, so it would compare text, and a set of
 * days or a day left out is more than one range, which no clause holds today.
 *
 * MORE THAN AND LESS THAN are exact: the session holds an end that leaves its
 * value out (`{ exclusive: v }`, `vizfootprint/data` · `RangeEnd`), so "more
 * than 5" is recorded as itself, never as "at least" some other number. Their
 * words are the library's range words (`rangeWords`): on a date column they
 * read "after" and "before", in the form and in the sentence alike. BETWEEN
 * keeps both ends unless it is asked to leave one out (`leavesOutLow`,
 * `leavesOutHigh`); with both kept its record is the closed pair it always was.
 *
 * TYPED TEXT is read once, by the column's type, and what cannot be read is
 * refused in a sentence before anything lands: a number column reads a number
 * literal (the rule the CSV reader types a column by); a true/false column
 * reads exactly `true` or `false`; a date bound is exactly `YYYY-MM-DD`, a day
 * that exists (`epochDayOf`, the library's calendar rule) and names a moment
 * (`momentOf`: year 0001 on, so year 0000 is refused in its own words, never
 * compared as text), with no time and no offset. A number literal that would
 * land as another number is refused, naming it: a non-zero text that reads 0
 * (`1e-400`), and a whole number the record would print as another number,
 * decided by reading the text exactly whatever its spelling
 * (`9007199254740993`, `9.007199254740993e15`; `1e23` prints `1e+23` and lands). The items of one of land once
 * each, by value, in the order first typed. Those three are read after trimming the spaces around them. A text
 * value is exactly what was typed, spaces included, so a cell holding spaces
 * can be selected; only the items of `one of` are trimmed around each comma. The value is then judged by the library's
 * own door rule for a selection's value (`unaddressableClause`, the session's
 * own step). A sentence that repeats what was typed quotes it through the
 * library's owner for caller text (`quote`: quoted, escaped, cut).
 *
 * A DATE BOUND IS ONE MOMENT. The session holds a date bound as ISO text and
 * compares it as the moment it names, and a day alone names 00:00 UTC of that
 * day (`vizfootprint/data` · "One rule for a range's two ends"). So on a column
 * holding times "at most 2026-01-05" leaves out `2026-01-05T10:00Z`, and
 * "after 2026-01-05" keeps it. The sentence of the landed act says the moment
 * on those two bounds: "up to 2026-01-05 00:00 UTC", "after 2026-01-05 00:00 UTC".
 */
import type { ColumnType } from '../data/types.js';
import { momentOf } from '../data/rangeEnd.js';
import { epochDayOf, isoOf } from '../derive/index.js';
import { columnTitle, frameScaleOf, unaddressableClause, unaddressableValueRefusal } from '../encoding/index.js';
import { quote } from '../name/quote.js';
import type { ChartEmission } from '../selection/index.js';
import { rangeWords } from './orderedHistory/sentence/commitWords.js';

/**
 * A column as the condition reads it: its field, its declared type, and the label and unit a person
 * declared for it. A plain shape, so any host hands what it holds: an overview's column facet
 * (`ColumnFacet`) and the screen's `ColumnView` both fit as they are.
 */
export interface ConditionColumn {
  readonly field: string;
  /** The declared type: `number`, `date`, `string`, `boolean`; any other type is offered nothing. */
  readonly type: string;
  /** The display label a person declared, echoed verbatim. */
  readonly label?: string;
  /** The unit a person declared, echoed verbatim. */
  readonly unit?: string;
}

/** The comparisons a person may set. */
export type ConditionOperator = 'at-least' | 'at-most' | 'more-than' | 'less-than' | 'between' | 'equal' | 'not-equal' | 'one-of';

/**
 * The word of a strict bound, read off the library's one owner of range words (`rangeWords`), so the form
 * and the sentence say one thing: a number's "more than" / "less than", a date's "after" / "before". The
 * sample end is of the kind asked about (a number, a documented moment): the words follow the kind the range
 * is compared as, and the end itself is left unsaid.
 */
function strictWord(is: 'more-than' | 'less-than', end: number | string): string {
  const range = is === 'more-than' ? [{ exclusive: end }, null] : [null, { exclusive: end }];
  return rangeWords(range, () => '')!.trim();
}

/**
 * A moment for {@link strictWord} to ask about: any documented moment says a date's words. It names its own time,
 * so the range words add nothing after it (a day alone gains "00:00 UTC" on a strict low bound).
 */
const A_DATE = '2000-01-01T00:00:00Z';

/** The words each comparison is offered under (a number column's; a date column's strict bounds and its day: {@link conditionWords}). */
export const CONDITION_WORDS: Readonly<Record<ConditionOperator, string>> = {
  'at-least': 'at least',
  'at-most': 'at most',
  'more-than': strictWord('more-than', 0),
  'less-than': strictWord('less-than', 0),
  between: 'between',
  equal: 'equal to',
  'not-equal': 'not equal to',
  'one-of': 'one of',
};

/** A date's equal: the moments of one UTC day, never the day's text (see the file's head). */
const ON_THE_DAY = 'on the UTC day';

/** The words a comparison is offered under on a column of this type: {@link CONDITION_WORDS}, except a date's "after", "before" and "on the UTC day". */
export function conditionWords(is: ConditionOperator, type: string): string {
  if (type !== 'date') return CONDITION_WORDS[is];
  if (is === 'more-than' || is === 'less-than') return strictWord(is, A_DATE);
  return is === 'equal' ? ON_THE_DAY : CONDITION_WORDS[is];
}

const BOUNDS: readonly ConditionOperator[] = ['at-least', 'at-most', 'more-than', 'less-than', 'between'];
const VALUES: readonly ConditionOperator[] = ['equal', 'not-equal', 'one-of'];
const NUMBER: readonly ConditionOperator[] = [...BOUNDS, ...VALUES];
const DATE: readonly ConditionOperator[] = [...BOUNDS, 'equal'];

/** The comparisons a column of this declared type is offered, in the order they are shown. */
export function conditionsFor(type: string): readonly ConditionOperator[] {
  switch (type) {
    case 'number':
      return NUMBER;
    case 'date':
      return DATE;
    case 'string':
      return VALUES;
    case 'boolean':
      return ['equal', 'not-equal'];
    default:
      return [];
  }
}

/** A column's name to a person: its declared label and unit, the axis title's own rule (`columnTitle`). */
export function conditionColumnName(column: ConditionColumn): string {
  return columnTitle(column);
}

/** What a person asked for: the column, the comparison, and the text typed (two texts for between; `'true'`/`'false'` for a true/false column). */
export interface AskedCondition {
  readonly column: ConditionColumn;
  readonly is: ConditionOperator;
  readonly text: string;
  /** The high end, for `between`. */
  readonly to?: string;
  /** For `between`: the range leaves the low end's value out ("more than" it). Default: the low end is kept. */
  readonly leavesOutLow?: boolean;
  /** For `between`: the range leaves the high end's value out ("less than" it). Default: the high end is kept. */
  readonly leavesOutHigh?: boolean;
}

/** The emission to land, or the sentence that says why nothing lands. */
export type ConditionAnswer = { readonly ok: true; readonly emission: ChartEmission } | { readonly ok: false; readonly sentence: string };

const refuse = (sentence: string): ConditionAnswer => ({ ok: false, sentence });

/** A number literal, as the CSV reader types a column: some text, read whole as a finite number; `-0` is `0`, the one value both are. */
function numberOf(text: string): number | null {
  const n = Number(text);
  return text.trim() !== '' && Number.isFinite(n) ? n + 0 : null;
}

/** The hex, binary and octal literals the CSV reader reads too: always whole, and `BigInt` reads them exactly. */
const RADIX = /^0[xXbBoO]/;

/** Every other number literal `Number` reads as finite: a sign, digits with an optional fraction, an optional exponent. */
const DECIMAL = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

/**
 * The whole number a literal names, exactly, or `null` when it names a fraction (its digits, after the exponent
 * is applied, leave a part that is not zero). Read by the text, never through a double: `9007199254740993.0`,
 * `9.007199254740993e15` and `9007199254740993e0` all name 9007199254740993.
 */
function exactWhole(typed: string): bigint | null {
  if (RADIX.test(typed)) return BigInt(typed);
  // `numberOf` read it as a finite number, so it is one of DECIMAL's spellings
  const [, sign, int, fraction = '', exponent = '0'] = DECIMAL.exec(typed)!;
  const digits = `${int}${fraction}`;
  const shift = Number(exponent) - fraction.length;
  let whole: bigint;
  if (shift >= 0) {
    whole = BigInt(digits) * 10n ** BigInt(shift);
  } else {
    // asked only past the safe range, so the whole part has digits: `cut` is past the first of them
    const cut = digits.length + shift;
    if (/[1-9]/.test(digits.slice(cut))) return null;
    whole = BigInt(digits.slice(0, cut));
  }
  return sign === '-' ? -whole : whole;
}

/**
 * Why a number literal would land as another number, or `null` when it lands as typed (ordinary rounding of a
 * fraction, as `0.1`, is the number the text names to every reader). Two literals change silently: text with a
 * digit other than 0 before its exponent that reads 0 (`1e-400`), and a whole number past
 * `Number.MAX_SAFE_INTEGER` that the record would PRINT as another number: the typed whole number, read
 * exactly whatever its spelling, against the exact value of the text the record prints for it (`String(n)`,
 * the words of a point). `9007199254740993` prints `9007199254740992` and is refused; `1e23` prints `1e+23`,
 * the number typed, and lands (a cell read from the same text is the same double). Past that range no double
 * holds a fraction, so a typed fraction there is refused too (`9007199254740993.5` would print `…994`).
 */
function changedNumber(typed: string, n: number): string | null {
  if (n === 0 && /[1-9]/.test(typed.replace(/[eE][+-]?\d+$/, ''))) return 'is too close to 0 to be held as a number (it reads as 0)';
  if (Math.abs(n) <= Number.MAX_SAFE_INTEGER) return null;
  const whole = exactWhole(typed);
  // past the safe range every number is whole, and so is the text it prints as
  const printed = String(n);
  // past the safe range no double holds a fraction: a typed fraction would print as a whole number
  if (whole === null) return `is a fraction a number cannot hold exactly (it would read as ${printed})`;
  if (whole === exactWhole(printed)) return null;
  return `is a whole number a number cannot hold exactly (it would read as ${printed})`;
}

/** Exactly an ISO-8601 calendar date, `YYYY-MM-DD`, with no time and no offset: the spelling whose text order is its date order. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * One typed value as the column's own kind, or the sentence refusing it. A number, a date and true/false
 * are read after trimming the spaces around them; a text value is the text exactly as typed, spaces
 * included, except an item of `one of` (`listItem`), which is trimmed around its commas.
 */
function valueOf(text: string, column: ConditionColumn, is: ConditionOperator, listItem = false): { readonly value: unknown } | { readonly sentence: string } {
  const exact = !listItem && column.type !== 'number' && column.type !== 'date' && column.type !== 'boolean';
  const typed = exact ? text : text.trim();
  const name = conditionColumnName(column);
  if (typed === '') return { sentence: `type a value for ${name}` };
  // a bound bounds the column; equal, not equal and one of compare a value with it
  const use = BOUNDS.includes(is) ? `bound ${name}` : `be compared with ${name}`;
  switch (column.type) {
    case 'number': {
      const n = numberOf(typed);
      if (n === null) return { sentence: `${quote(typed)} is not a number, so it cannot ${use}` };
      const changed = changedNumber(typed, n);
      return changed === null ? { value: n } : { sentence: `${quote(typed)} ${changed}, so it cannot ${use}` };
    }
    case 'boolean':
      if (typed === 'true') return { value: true };
      if (typed === 'false') return { value: false };
      return { sentence: `${quote(typed)} is neither true nor false, the two values ${name} holds` };
    case 'date':
      if (!DAY_ONLY.test(typed) || epochDayOf(typed) === null) return { sentence: `${quote(typed)} is not a day written YYYY-MM-DD that exists, so it cannot ${use}` };
      // a day that exists AND names a moment (year 0001 on), so the session compares it as a moment, never as text
      if (momentOf(typed) === null) return { sentence: `${quote(typed)} is before 0001-01-01, the first day a moment can name, so it cannot ${use}` };
      return { value: typed };
    default:
      return { value: typed };
  }
}

/** The values of `one of`: the typed text split at its commas, each one a value, each value once (SameValueZero, first seen first). */
function valuesOf(text: string, column: ConditionColumn): { readonly values: readonly unknown[] } | { readonly sentence: string } {
  const values = new Set<unknown>();
  for (const piece of text.split(',')) {
    const one = valueOf(piece, column, 'one-of', true);
    if ('sentence' in one) return { sentence: `${one.sentence} (one of takes values separated by commas)` };
    values.add(one.value);
  }
  return { values: [...values] };
}

/** The emission the condition is, before any value is judged. */
function emissionOf(asked: AskedCondition): ConditionAnswer {
  const { column, is } = asked;
  const field = column.field;
  if (is === 'one-of') {
    const read = valuesOf(asked.text, column);
    if ('sentence' in read) return refuse(read.sentence);
    return { ok: true, emission: { rawValue: { values: read.values }, encoding: { kind: 'match', field } } };
  }
  const read = valueOf(asked.text, column, is);
  if ('sentence' in read) return refuse(read.sentence);
  const v = read.value;
  if (is === 'equal' && column.type === 'date') {
    const day = dayOf(v as string);
    return day === null ? refuse(`the day after ${quote(v as string)} cannot be named, so that day cannot be bounded on ${conditionColumnName(column)}`) : interval(field, day);
  }
  if (is === 'equal') return { ok: true, emission: { rawValue: v, encoding: { kind: 'point', field } } };
  if (is === 'not-equal') return { ok: true, emission: { rawValue: { values: [v], exclude: true }, encoding: { kind: 'match', field } } };
  let range: readonly [unknown, unknown];
  if (is === 'between') {
    const high = valueOf(asked.to ?? '', column, is);
    if ('sentence' in high) return refuse(high.sentence);
    const h = high.value;
    const leavesOut = asked.leavesOutLow === true || asked.leavesOutHigh === true;
    // both ends are the column's one kind: two numbers, or two ISO days, whose text order is their date order
    // ORDER first: reversed ends are that fault whatever is left out; only equal ends that leave one out lack room
    if ((v as number | string) > (h as number | string)) {
      // the sentence a between has always given when it keeps both ends; one that leaves an end out does not say it keeps both
      return refuse(`the low end ${String(v)} is above the high end ${String(h)}: between ${leavesOut ? 'takes its ends' : 'keeps both ends,'} low first`);
    }
    if (leavesOut && v === h) {
      return refuse(`the low end ${String(v)} is not below the high end ${String(h)}: a range that leaves out an end must have room between its ends`);
    }
    // an end left out is the marker; an end kept is the plain value, so a between that leaves none out is today's pair
    range = [asked.leavesOutLow === true ? { exclusive: v } : v, asked.leavesOutHigh === true ? { exclusive: h } : h];
  } else if (is === 'at-least' || is === 'more-than') {
    range = [is === 'more-than' ? { exclusive: v } : v, null];
  } else {
    range = [null, is === 'less-than' ? { exclusive: v } : v];
  }
  return interval(field, range);
}

/**
 * A HALF-OPEN OR TEXT RANGE rides the interval emission as the session's own `filter` range holds it
 * (`IntervalClause`: a bound may be null or leave its value out, and a date's bounds are ISO text); the emission's type names
 * the numeric pair a brush draws, so it is widened here, as `VizHistogram`'s date bins are.
 */
function interval(field: string, range: readonly [unknown, unknown]): ConditionAnswer {
  return { ok: true, emission: { rawValue: range as unknown as [number, number], encoding: { kind: 'interval', field } } };
}

/**
 * The moments of one UTC day as the range a date bound already is: the day kept, the next day left out. `null`
 * for the last day a date can name (9999-12-31), whose next day no date names.
 */
function dayOf(day: string): readonly [unknown, unknown] | null {
  const next = isoOf(epochDayOf(day)! + 1);
  return next === null ? null : [day, { exclusive: next }];
}

/**
 * The condition a person asked for, as the emission a chart would land for it,
 * or the sentence refusing it before anything lands: a comparison the column's
 * type is not offered, a value missing or one the column's type cannot read
 * (a number, exactly true or false, a `YYYY-MM-DD` day that exists), a
 * between whose low end is above its high end (or equal to it, when an end
 * is left out), or a value the library's door
 * rule refuses (in its own words, `unaddressableValueRefusal`).
 */
export function conditionEmission(asked: AskedCondition): ConditionAnswer {
  const name = conditionColumnName(asked.column);
  if (!conditionsFor(asked.column.type).includes(asked.is)) {
    return refuse(`${name} is not offered “${conditionWords(asked.is, asked.column.type)}”: its type is ${asked.column.type}`);
  }
  const answer = emissionOf(asked);
  if (!answer.ok) return answer;
  const { emission } = answer;
  const kind = emission.encoding.kind as 'point' | 'interval' | 'match';
  const scale = frameScaleOf(asked.column.type as ColumnType);
  const wrong = unaddressableClause(kind, emission.rawValue, scale);
  // The session asks the same rule at its door; asking it here keeps the control from landing what
  // the session would refuse if a type or a comparison is added without its reading.
  /* v8 ignore next 2 -- no typed value reaches a refusal today: each offered type's text is read above into the kind its scale takes */
  if (wrong !== null) {
    // `scale` is defined whenever the door rule refuses: it answers null for a type nothing folds from
    return refuse(unaddressableValueRefusal(`the condition on ${name}`, asked.column.field, kind, scale!, wrong.delivered));
  }
  return answer;
}
