/**
 * A CONDITION ON A COLUMN, AS A CHART'S OWN ACT — the rules behind
 * `<ColumnFilter>` (`./ColumnFilter.tsx`), apart from React.
 *
 * A person names a column, a comparison and a value, and the condition becomes
 * the `ChartEmission` a chart would emit for it, so it lands through the same
 * door (`SessionView.emit`) as a brush or a click, and an agent's `filter` or
 * `select` lands the same record:
 *
 * | comparison    | emission                                   | the record                     |
 * |---------------|--------------------------------------------|--------------------------------|
 * | at least v    | interval `[v, null]`                       | `filter`, range `[v, null]`    |
 * | at most v     | interval `[null, v]`                       | `filter`, range `[null, v]`    |
 * | between a, b  | interval `[a, b]` (both ends kept)         | `filter`, range `[a, b]`       |
 * | equal to v    | point `v`                                  | `select`, value `v`            |
 * | not equal to v| match `{ values: [v], exclude: true }`     | `select`, values, exclude      |
 * | one of a, b   | match `{ values: [a, b] }`                 | `select`, values               |
 *
 * WHAT A COLUMN IS OFFERED is read from its declared type, and nothing else is
 * offered: a number or a date takes the bounds (a date's bounds are ISO-8601
 * text, which the session compares as text, so text order is date order); text
 * takes equal, not equal and one of; a true/false column takes equal and not
 * equal; a column of no declared type takes nothing.
 *
 * MORE THAN AND LESS THAN ARE NOT OFFERED. A bound the session holds keeps its
 * end (`[v, null]` is "v or more"), and turning "more than 5" into "at least"
 * some other number would record a condition nobody asked for. The two wait
 * for an exact strict bound.
 *
 * TYPED TEXT is read once, by the column's type: a number column reads a
 * number literal (the rule the CSV reader types a column by); anything else
 * stays the text it is, and is judged by the library's own door rule for a
 * selection's value (`unaddressableClause`, the session's own step), so a word
 * typed for a number is refused in the library's sentence before anything
 * lands. A date bound must be written `YYYY-MM-DD` (a time may follow), the one
 * spelling whose text order is its date order.
 */
import type { ColumnType } from 'vizfootprint/data';
import { columnTitle, frameScaleOf, unaddressableClause, unaddressableValueRefusal } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import type { ColumnView } from '../adapter/types.js';
import { epochOf } from '../primitives/scales.js';

/** The comparisons a person may set. */
export type ConditionOperator = 'at-least' | 'at-most' | 'between' | 'equal' | 'not-equal' | 'one-of';

/** The words each comparison is offered under. */
export const CONDITION_WORDS: Readonly<Record<ConditionOperator, string>> = {
  'at-least': 'at least',
  'at-most': 'at most',
  between: 'between',
  equal: 'equal to',
  'not-equal': 'not equal to',
  'one-of': 'one of',
};

const BOUNDS: readonly ConditionOperator[] = ['at-least', 'at-most', 'between'];

/** The comparisons a column of this declared type is offered, in the order they are shown. */
export function conditionsFor(type: string): readonly ConditionOperator[] {
  switch (type) {
    case 'number':
    case 'date':
      return BOUNDS;
    case 'string':
      return ['equal', 'not-equal', 'one-of'];
    case 'boolean':
      return ['equal', 'not-equal'];
    default:
      return [];
  }
}

/** A column's name to a person: its declared label and unit, the axis title's own rule (`columnTitle`). */
export function conditionColumnName(column: ColumnView): string {
  return columnTitle(column);
}

/** What a person asked for: the column, the comparison, and the text typed (two texts for between; `'true'`/`'false'` for a true/false column). */
export interface AskedCondition {
  readonly column: ColumnView;
  readonly is: ConditionOperator;
  readonly text: string;
  /** The high end, for `between`. */
  readonly to?: string;
}

/** The emission to land, or the sentence that says why nothing lands. */
export type ConditionAnswer = { readonly ok: true; readonly emission: ChartEmission } | { readonly ok: false; readonly sentence: string };

const refuse = (sentence: string): ConditionAnswer => ({ ok: false, sentence });

/** A number literal, as the CSV reader types a column: some text, read whole as a finite number. */
function numberOf(text: string): number | null {
  return text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : null;
}

/** ISO-8601 calendar date at the start: the spelling whose text order is its date order. */
const ISO_DAY = /^\d{4}-\d{2}-\d{2}(?:$|T)/;

/** One typed value as the column's own kind, or the sentence refusing it. */
function valueOf(text: string, column: ColumnView): { readonly value: unknown } | { readonly sentence: string } {
  const typed = text.trim();
  const name = conditionColumnName(column);
  if (typed === '') return { sentence: `type a value for ${name}` };
  if (column.type === 'number') return { value: numberOf(typed) ?? typed };
  if (column.type === 'boolean') return { value: typed === 'true' };
  if (column.type === 'date' && !(ISO_DAY.test(typed) && epochOf(typed) !== null)) {
    return { sentence: `“${typed}” is not a date written as YYYY-MM-DD, so it cannot bound ${name}` };
  }
  return { value: typed };
}

/** The values of `one of`: the typed text split at its commas, each one a value. */
function valuesOf(text: string, column: ColumnView): { readonly values: readonly unknown[] } | { readonly sentence: string } {
  const values: unknown[] = [];
  for (const piece of text.split(',')) {
    const one = valueOf(piece, column);
    if ('sentence' in one) return { sentence: `${one.sentence} (one of takes values separated by commas)` };
    values.push(one.value);
  }
  return { values };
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
  const read = valueOf(asked.text, column);
  if ('sentence' in read) return refuse(read.sentence);
  const v = read.value;
  if (is === 'equal') return { ok: true, emission: { rawValue: v, encoding: { kind: 'point', field } } };
  if (is === 'not-equal') return { ok: true, emission: { rawValue: { values: [v], exclude: true }, encoding: { kind: 'match', field } } };
  let range: readonly [unknown, unknown];
  if (is === 'between') {
    const high = valueOf(asked.to ?? '', column);
    if ('sentence' in high) return refuse(high.sentence);
    const h = high.value;
    // both ends are one kind here, or the door rule below refuses the pair; numbers and ISO dates order alike
    if (typeof v === typeof h && (v as number | string) > (h as number | string)) {
      return refuse(`the low end ${String(v)} is above the high end ${String(h)}: between keeps both ends, low first`);
    }
    range = [v, h];
  } else {
    range = is === 'at-least' ? [v, null] : [null, v];
  }
  // A HALF-OPEN OR TEXT RANGE rides the interval emission as the session's own `filter` range holds it
  // (`IntervalClause`: a bound may be null, and a date's bounds are ISO text); the emission's type names
  // the numeric pair a brush draws, so it is widened here, as `VizHistogram`'s date bins are.
  return { ok: true, emission: { rawValue: range as unknown as [number, number], encoding: { kind: 'interval', field } } };
}

/**
 * The condition a person asked for, as the emission a chart would land for it,
 * or the sentence refusing it before anything lands: a comparison the column's
 * type is not offered, a value missing or of the wrong kind (in the library's
 * own words, `unaddressableValueRefusal`), a date not written `YYYY-MM-DD`, or
 * a between whose low end is above its high end.
 */
export function conditionEmission(asked: AskedCondition): ConditionAnswer {
  const name = conditionColumnName(asked.column);
  if (!conditionsFor(asked.column.type).includes(asked.is)) {
    return refuse(`${name} is not offered “${CONDITION_WORDS[asked.is]}”: its type is ${asked.column.type}`);
  }
  const answer = emissionOf(asked);
  if (!answer.ok) return answer;
  const { emission } = answer;
  const kind = emission.encoding.kind as 'point' | 'interval' | 'match';
  const scale = frameScaleOf(asked.column.type as ColumnType);
  const wrong = unaddressableClause(kind, emission.rawValue, scale);
  // `scale` is defined whenever the door rule refuses: it answers null for a type nothing folds from
  return wrong === null ? answer : refuse(unaddressableValueRefusal(`the condition on ${name}`, asked.column.field, kind, scale!, wrong.delivered));
}
