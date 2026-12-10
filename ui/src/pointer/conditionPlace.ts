/**
 * A CONDITION'S PLACE ON A CONDITION PANEL — pure, no DOM. The condition panel
 * (`<ColumnFilter>`, `../panels/ColumnFilter.tsx`) is where a person makes a
 * condition on a column: a `filter` range or a `select` of a value, of all but
 * one value, or of several values. A condition a chart has no place for (a range
 * open at one end, several values, a column the chart does not draw, a view
 * that draws no chart) is shown on that panel, but only when a person could
 * make EXACTLY that record there.
 *
 * This file reads the act and answers how the panel makes it: the column types
 * and the comparisons that land this record (`ways`), and the words for it.
 * Which columns a panel offers, and of which type, is the panel's to say: each
 * column option carries `data-field`, `data-type` (its declared type) and
 * `data-conditions` (the comparisons that type is offered, the core's
 * `conditionsFor`). `placementOf` asks for a panel holding an option that
 * matches one of the ways, so a panel that does not offer the column, or not
 * with that comparison, is no place: the play says no element matches.
 *
 * What a panel makes, by the core's rule (`vizfootprint/session` · `conditionEmission`,
 * read here as types only, as the pointer reads the session; a test pins the two
 * together over every column type and comparison):
 *
 * | the record | column type | comparison |
 * |---|---|---|
 * | range `[v, null]`, `[{ exclusive: v }, null]` | number (a finite number), date (a `YYYY-MM-DD` day that names a moment) | at least, more than |
 * | range `[null, v]`, `[null, { exclusive: v }]` | the same | at most, less than |
 * | range `[a, b]`, either end left out | the same, both ends one kind, low first (equal ends only when both are kept) | between (a date's `[d, { exclusive: next day }]` is also "on the UTC day") |
 * | select `value: v` | number, text (not empty, no line break: a text box drops one), true/false | equal |
 * | select `values: [v]`, `exclude: true` | the same | not equal |
 * | select `values: [a, …]` | number, text (each with no comma, no line break and no space around it, not empty), each value once | one of |
 *
 * A number is a finite one that is not `-0` (the panel lands `-0` as `0`). Nothing
 * else is made on the panel: a date's equal lands a range, never a point, and a
 * true/false column is offered no "one of".
 */
import { momentOf, quote } from 'vizfootprint/def';
import type { ConditionOperator, DispatchAction } from 'vizfootprint/session';
import { comparisonWords } from './words.js';

/**
 * The host's lookup from a view id to the selector of the element its condition panel (`<ColumnFilter>`) is drawn
 * in: the panel whose `onEmit` lands on that view. `undefined` = no condition panel lands conditions there.
 */
export type ConditionPanelLookup = (viewId: string) => string | undefined;

/** The declared column types a condition panel offers comparisons for. */
export type PanelColumnType = 'number' | 'date' | 'string' | 'boolean';

/** One way a person makes the record on the panel: a column of this declared type, with this comparison chosen. */
export interface PanelWay {
  readonly type: PanelColumnType;
  readonly is: ConditionOperator;
}

/** How the panel makes an act: on which view and column, the ways, and the words shown beside the arrow. */
export interface MadeOnPanel {
  readonly viewId: string;
  readonly field: string;
  readonly ways: readonly PanelWay[];
  readonly words: string;
}

/** A value the panel can type: a finite number that is not `-0`, a text, or true/false. */
type Typed = { readonly kind: 'number'; readonly value: number } | { readonly kind: 'text'; readonly value: string } | { readonly kind: 'boolean'; readonly value: boolean };

function typedOf(value: unknown): Typed | undefined {
  if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0) ? { kind: 'number', value } : undefined;
  if (typeof value === 'string') return { kind: 'text', value };
  return typeof value === 'boolean' ? { kind: 'boolean', value } : undefined;
}

/** The column type a value is compared on by equal, not equal and one of: a number on a number column, a text on a text column, true/false on a true/false one. */
const VALUE_TYPE: Readonly<Record<Typed['kind'], PanelColumnType>> = { number: 'number', text: 'string', boolean: 'boolean' };

/** How a value is said: a text quoted by the library's rule, a number or true/false as written. */
const said = (typed: Typed): string => (typed.kind === 'text' ? quote(typed.value) : String(typed.value));

/** Exactly an ISO-8601 calendar date: the one spelling a date bound is typed in. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** A range bound the panel can type: a number on a number column, or a day that names a moment on a date column. */
type Bound = { readonly type: 'number'; readonly value: number } | { readonly type: 'date'; readonly value: string };

function boundOf(value: unknown): Bound | undefined {
  if (typeof value === 'string') return DAY_ONLY.test(value) && momentOf(value) !== null ? { type: 'date', value } : undefined;
  const typed = typedOf(value);
  return typed?.kind === 'number' ? { type: 'number', value: typed.value } : undefined;
}

/** A recorded range end: its bound and whether it leaves its value out; `null` for an open end; `undefined` for one the panel cannot type. */
function endOf(end: unknown): End | null | undefined {
  if (end === null) return null;
  const out = typeof end === 'object' && end !== null && 'exclusive' in end;
  const bound = boundOf(out ? (end as { readonly exclusive: unknown }).exclusive : end);
  return bound === undefined ? undefined : { bound, out };
}

/**
 * A bound as the words say it: a number as written; a day quoted, then its moment (`00:00 UTC`) where the
 * record's own words say it.
 */
const sayBound = (bound: Bound, moment = false): string => (bound.type === 'date' ? `${quote(bound.value)}${moment ? ` ${DAY_START}` : ''}` : String(bound.value));

/** The moment a day alone is compared as, spelled as the record's words spell it. */
const DAY_START = '00:00 UTC';

type End = { readonly bound: Bound; readonly out: boolean };

/**
 * Whether the words say an end's moment: the record's own rule (`vizfootprint/data` · `saysItsMoment`, used by the
 * core's `rangeWords` for the chip, the log and the panel's condition in force), for ends that are days alone, as
 * every date bound the panel makes is. A day is compared as one moment, 00:00 UTC; where a bare day would read as the
 * whole day (a kept high end, a low end that leaves its value out) the moment is said, and two kept ends that are one
 * day are one moment. The pointer reads the session as types only, so the rule is written here, and a test holds the
 * two equal over every pair of day ends.
 */
function saysMoment(end: End, other: End | null, at: 0 | 1): boolean {
  if (end.bound.type !== 'date') return false;
  if (at === 0 ? end.out : !end.out) return true;
  return other !== null && !end.out && !other.out && other.bound.value === end.bound.value;
}

/** The UTC day after a day that names a moment, as the record writes a day (asked only of a day below another, so never of 9999-12-31). */
const nextDay = (day: string): string => new Date(momentOf(day)! + 86_400_000).toISOString().slice(0, 10);

type Ways = { readonly ways: readonly PanelWay[]; readonly words: string };

function rangeWays(range: readonly [unknown, unknown]): Ways | undefined {
  const lo = endOf(range[0]);
  const hi = endOf(range[1]);
  if (lo === undefined || hi === undefined) return undefined;
  if (lo !== null && hi === null) {
    const is = lo.out ? 'more-than' : 'at-least';
    return { ways: [{ type: lo.bound.type, is }], words: `${comparisonWords(is, lo.bound.type)} ${sayBound(lo.bound, saysMoment(lo, null, 0))}, no upper end` };
  }
  if (lo === null && hi !== null) {
    const is = hi.out ? 'less-than' : 'at-most';
    return { ways: [{ type: hi.bound.type, is }], words: `${comparisonWords(is, hi.bound.type)} ${sayBound(hi.bound, saysMoment(hi, null, 1))}, no lower end` };
  }
  if (lo === null || hi === null || lo.bound.type !== hi.bound.type) return undefined;
  // both ends one kind, low first: two numbers, or two days whose text order is their date order
  const [a, b] = [lo.bound.value, hi.bound.value];
  if (a > b || (a === b && (lo.out || hi.out))) return undefined;
  const type = lo.bound.type;
  if (type === 'date' && !lo.out && hi.out && nextDay(a as string) === b) {
    return { ways: [{ type, is: 'between' }, { type, is: 'equal' }], words: `${comparisonWords('equal', type)} ${sayBound(lo.bound)}` };
  }
  if (type === 'date' && a === b) {
    // two kept ends that are one day: one moment, said once, as the record says it
    return { ways: [{ type, is: 'between' }], words: `${comparisonWords('between', type)} ${sayBound(lo.bound)} and ${sayBound(hi.bound)}: one moment, ${sayBound(lo.bound, true)}` };
  }
  const leftOut = lo.out && hi.out ? ', leaving out both ends' : lo.out ? ', leaving out the low end' : hi.out ? ', leaving out the high end' : '';
  return { ways: [{ type, is: 'between' }], words: `${comparisonWords('between', type)} ${sayBound(lo.bound, saysMoment(lo, hi, 0))} and ${sayBound(hi.bound, saysMoment(hi, lo, 1))}${leftOut}` };
}

/** A line feed or a carriage return: a text box drops them from what is typed or pasted, so no text holding one can be typed there. */
const LINE_BREAK = /[\r\n]/;

/** One value for equal or not equal: any text but the empty one or one with a line break, a number, true/false. */
function oneValue(value: unknown): Typed | undefined {
  const typed = typedOf(value);
  return typed?.kind === 'text' && (typed.value === '' || LINE_BREAK.test(typed.value)) ? undefined : typed;
}

/** An item of one of: typed between commas, so a text with no comma, no line break, no space around it and not empty. */
const listItem = (typed: Typed): boolean => typed.kind !== 'text' || (typed.value !== '' && !typed.value.includes(',') && !LINE_BREAK.test(typed.value) && typed.value.trim() === typed.value);

function valuesWays(values: readonly unknown[], exclude: boolean): Ways | undefined {
  if (exclude) {
    const typed = values.length === 1 ? oneValue(values[0]) : undefined;
    if (typed === undefined) return undefined;
    const type = VALUE_TYPE[typed.kind];
    return { ways: [{ type, is: 'not-equal' }], words: `${comparisonWords('not-equal', type)} ${said(typed)}` };
  }
  const typed = values.map(typedOf);
  const first = typed[0];
  // each value once, all one kind, and a kind offered one of (true/false is not)
  if (first === undefined || first.kind === 'boolean' || new Set(values).size !== values.length) return undefined;
  if (!typed.every((t) => t !== undefined && t.kind === first.kind && listItem(t))) return undefined;
  const type = VALUE_TYPE[first.kind];
  return { ways: [{ type, is: 'one-of' }], words: `${comparisonWords('one-of', type)} ${(typed as readonly Typed[]).map(said).join(', ')}` };
}

function selectWays(act: Extract<DispatchAction, { readonly verb: 'select' }>): { readonly field: string; readonly made: Ways | undefined } | undefined {
  if ('clear' in act || 'fields' in act || 'seed' in act) return undefined;
  if ('values' in act) return act.values === null ? undefined : { field: act.field, made: valuesWays(act.values, act.exclude === true) };
  if (act.value === null) return undefined;
  const typed = oneValue(act.value);
  if (typed === undefined) return { field: act.field, made: undefined };
  const type = VALUE_TYPE[typed.kind];
  return { field: act.field, made: { ways: [{ type, is: 'equal' }], words: `${comparisonWords('equal', type)} ${said(typed)}` } };
}

/**
 * How the condition panel makes this act, or `undefined` when it is not a condition (a clear, a cell, a walk,
 * any other verb) or no setting of the panel lands exactly this record.
 */
export function madeOnPanel(act: DispatchAction): MadeOnPanel | undefined {
  let field: string;
  let made: Ways | undefined;
  if (act.verb === 'filter') {
    if (act.range === null) return undefined;
    field = act.field;
    made = rangeWays(act.range as readonly [unknown, unknown]);
  } else if (act.verb === 'select') {
    const select = selectWays(act);
    if (select === undefined) return undefined;
    ({ field, made } = select);
  } else return undefined;
  return made === undefined ? undefined : { viewId: act.viewId, field, ways: made.ways, words: `a condition on ${quote(field)}: ${made.words}` };
}
