/**
 * THE ONE READER OF A RANGE END — kept, left out, or absent (`./types.ts` ·
 * `RangeEnd`) — AND THE ONE RULE FOR A RANGE'S TWO ENDS: what a valid end is,
 * and how two ends compare. Every consumer of an interval's two ends asks
 * here: the row test and its SQL (`./predicate.ts`), the wire reading
 * (`./clauseFromWire.ts`), the selection ports' judge, the session's door,
 * replay, the agent's admission, the words, the carriers and the charts. A
 * second reading would be a second answer to "is 30 in this range".
 *
 * THE RULE ({@link judgeRange}, {@link compareRange}):
 *   - a range is a pair, `[low, high]`; `null` on one side is no bound there,
 *     never on both;
 *   - an end holds a NUMBER, finite, or a MOMENT: a date string in one of the
 *     documented ISO 8601 spellings (`../derive/dates.ts` ·
 *     `ISO_INSTANT_PATTERN`, the library's one reader of a date string) or a
 *     real `Date`; both ends hold the same kind;
 *   - moments compare as instants, never as text: `2020-01-05` (the start of
 *     that day, in UTC) is the same moment as `2020-01-05T00:00:00Z` and as
 *     `2020-01-05 00:00`, and `2020-01-05T20:00:00-05:00` is after
 *     `2020-01-06T00:30:00+01:00`;
 *   - the low end is not above the high end. Equal ends are one value (kept
 *     by both, or by none when an end leaves it out).
 *
 * The marker is `{ exclusive: v }`, and it is exactly what a saved copy of
 * the record keeps: a plain object (its prototype `Object.prototype` or none)
 * with ONE own key, `exclusive`, an ordinary ENUMERABLE data property holding
 * one plain value that is not `null`, and a number only when it is finite (a
 * JSON log writes NaN and ±Infinity as `null`). Anything else in that shape is
 * not a marker; the door names why ({@link endIssue}).
 */
import { compareInstants, isoInstantOf, ISO_INSTANT_EXAMPLES, type Instant } from '../derive/dates.js';
import { readList } from '../meaning/readData.js';
import { Problems } from '../meaning/problems.js';
import { quote } from '../name/quote.js';
import { isPlainDate, isPlainValue } from './predicate.js';
import type { ExclusiveEnd } from './types.js';

/** An end, read: its value and whether the range leaves that value out. */
export interface ReadEnd {
  readonly value: unknown;
  readonly exclusive: boolean;
}

const MARKER_IS_PLAIN = 'an end that leaves its value out is a plain object, { exclusive: value }, never one with a prototype of its own (a class instance, or one made by Object.create)';
const NO_OTHER_KEY = 'an end that leaves its value out is { exclusive: value } with no other key';
const ORDINARY_PROPERTY = 'an end that leaves its value out holds its value as an ordinary property (enumerable, not a getter), the one a saved copy keeps';
const NEVER_NULL = 'an end that leaves its value out holds one value, never null — send null alone for no bound on that side';
const FINITE = 'an end that leaves its value out holds a finite number — send null alone for no bound on that side';
const PLAIN_VALUE = 'an end that leaves its value out holds one plain value (a string, number, boolean or date)';
const ONE_BOUND = 'each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out';

/**
 * THE ONE JUDGEMENT OF AN END THAT CLAIMS TO BE A MARKER, with ONE read of its
 * slot: `{ value }` for a well-formed marker (the value read in that one
 * read), `{ issue }` for an object that tries to be one, `undefined` for
 * anything that does not (a plain value, an array, `null`).
 */
function judgeMarker(end: unknown): { readonly value: unknown } | { readonly issue: string } | undefined {
  if (end === null || typeof end !== 'object' || Array.isArray(end) || !('exclusive' in end)) return undefined;
  const proto: unknown = Object.getPrototypeOf(end);
  // an `exclusive` that is not its own, or an object with a prototype of its own: not the plain object a copy keeps
  const keys = Reflect.ownKeys(end);
  if (!keys.includes('exclusive') || (proto !== Object.prototype && proto !== null)) return { issue: MARKER_IS_PLAIN };
  if (keys.length !== 1) return { issue: NO_OTHER_KEY };
  const slot = Object.getOwnPropertyDescriptor(end, 'exclusive');
  if (slot === undefined || !('value' in slot) || slot.enumerable !== true) return { issue: ORDINARY_PROPERTY };
  const value: unknown = slot.value;
  if (value === null) return { issue: NEVER_NULL };
  if (typeof value === 'number' && !Number.isFinite(value)) return { issue: FINITE };
  return isPlainValue(value) ? { value } : { issue: PLAIN_VALUE };
}

/** Is this end a well-formed `{ exclusive: v }`? */
export function isExclusiveEnd(end: unknown): end is ExclusiveEnd<unknown> {
  const judged = judgeMarker(end);
  return judged !== undefined && 'value' in judged;
}

/**
 * An end as its value and whether it is left out; `null` for an absent end.
 * A marker's value is the one its judgement read. A value that is not a
 * well-formed marker is read as a KEPT value, exactly as every end was read
 * before the marker existed — the door refuses the ones that are not plain
 * values ({@link endIssue}) before any of them is recorded.
 */
export function readEnd(end: unknown): ReadEnd | null {
  if (end === null || end === undefined) return null;
  const judged = judgeMarker(end);
  return judged !== undefined && 'value' in judged ? { value: judged.value, exclusive: true } : { value: end, exclusive: false };
}

/** Does either end of this pair leave its value out? A pair without one is today's bytes everywhere. */
export function holdsExclusiveEnd(bounds: readonly unknown[]): boolean {
  return bounds.some(isExclusiveEnd);
}

/**
 * THE DOOR RULE FOR ONE END: `null` when it is absent, one plain value, or a
 * well-formed marker; otherwise the sentence that says what it is instead.
 */
export function endIssue(end: unknown): string | null {
  if (isPlainValue(end)) return null;
  const judged = judgeMarker(end);
  if (judged === undefined) return ONE_BOUND;
  return 'issue' in judged ? judged.issue : null;
}

/**
 * ARE THESE THE SAME RANGE? Structural, end by end: the same value (`===`,
 * so `0` and `-0` are one value as the row test reads them) and the same
 * marker. For a click that clears its own range and for netting a brush with
 * its clear, where a carried copy of the pair is not the recorded object.
 */
export function sameRange(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== 2 || b.length !== 2) return false;
  return [0, 1].every((at) => {
    const x = readEnd(a[at]);
    const y = readEnd(b[at]);
    return x === null || y === null ? x === y : x.value === y.value && x.exclusive === y.exclusive;
  });
}

// ── the rule for two ends ───────────────────────────────────────────────────

/** One end as it compares: its value, whether the range leaves it out, and where it stands. */
export interface ComparedEnd<T> extends ReadEnd {
  readonly at: T;
}

/** A range as it compares: numbers, or moments (instants), and each end or `null` for no bound on that side. */
export type ComparedRange =
  | { readonly kind: 'number'; readonly lo: ComparedEnd<number> | null; readonly hi: ComparedEnd<number> | null }
  | { readonly kind: 'instant'; readonly lo: ComparedEnd<Instant> | null; readonly hi: ComparedEnd<Instant> | null };

/** How a door names an end in its sentences: `the low end` (the default), `the low end of the range`, … */
export type EndNames = (at: 0 | 1) => string;

const PLAIN_NAMES: EndNames = (at) => (at === 0 ? 'the low end' : 'the high end');

const NOT_A_PAIR = 'it is not a pair of two ends';
const BOTH_NULL = 'both ends are null';
const MIXED = 'one end is a number and the other a date string';

/** A moment, read off a value: a documented date string, or a real `Date` inside the years that spelling holds. */
export function instantOfValue(value: unknown): Instant | null {
  if (typeof value === 'string') return isoInstantOf(value);
  return isPlainDate(value) && Number.isFinite(value.getTime()) ? isoInstantOf(value.toISOString()) : null;
}

/** The one-sided range the words already have, kept by the other end alone: `[1, null] reads "at least 1"`, `[null, { exclusive: 3 }] reads "less than 3"`. */
function oneSided(end: ReadEnd, at: 0 | 1): string {
  const v = String(end.value);
  const written = end.exclusive ? `{ exclusive: ${v} }` : v;
  const words = at === 0 ? (end.exclusive ? 'more than' : 'at least') : end.exclusive ? 'less than' : 'up to';
  return `${at === 0 ? `[${written}, null]` : `[null, ${written}]`} reads "${words} ${v}"`;
}

/** What is wrong with one end's VALUE, which the marker rule already passed; `null` when it compares. */
function valueIssue(value: unknown, name: string, other: ReadEnd | null, at: 0 | 1): string | null {
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return `${name} is not a number (NaN) — an end is a finite number, or null for no bound on that side`;
    if (Number.isFinite(value)) return null;
    const example = other !== null && typeof other.value === 'number' && Number.isFinite(other.value) ? `: ${oneSided(other, at === 0 ? 1 : 0)}` : '';
    return `${name} is ${value > 0 ? 'infinity' : 'minus infinity'} — send null for no bound on that side${example}`;
  }
  if (instantOfValue(value) !== null) return null;
  return typeof value === 'string'
    ? `${name} is ${quote(value)}, which is not a date this library reads — write it in ISO 8601, for example ${ISO_INSTANT_EXAMPLES}`
    : `${name} is a date outside the years 0001 to 9999`;
}

/**
 * THE COMPARISON OF TWO ENDS, decided once: the range as it compares, or the
 * sentence that says why it cannot. Reads the pair it is handed in place; it
 * is for a range already copied as plain data (a record's, the door's copy)
 * and asks nothing about ORDER — a reversed range keeps no row, and that is
 * the door's to refuse ({@link judgeRange}). The engines ask it per clause;
 * a range it refuses keeps no row on either engine.
 */
export function compareRange(bounds: unknown, names: EndNames = PLAIN_NAMES): ComparedRange | { readonly issue: string } {
  if (!Array.isArray(bounds) || bounds.length !== 2) return { issue: NOT_A_PAIR };
  const pair = [bounds[0] as unknown, bounds[1] as unknown] as const;
  for (const at of [0, 1] as const) {
    const issue = endIssue(pair[at]);
    if (issue !== null) return { issue: `${names(at)}: ${issue}` };
  }
  const ends = [readEnd(pair[0]), readEnd(pair[1])] as const;
  for (const at of [0, 1] as const) {
    const value = ends[at]?.value;
    if (typeof value === 'boolean') return { issue: `${names(at)} holds ${String(value)}, which is neither a number nor an ISO date string` };
  }
  const kinds = new Set(ends.flatMap((end) => (end === null ? [] : [typeof end.value === 'number' ? 'number' : 'instant'])));
  if (kinds.size === 2) return { issue: MIXED };
  if (kinds.size === 0) return { issue: BOTH_NULL };
  for (const at of [0, 1] as const) {
    const end = ends[at];
    const issue = end === null ? null : valueIssue(end.value, names(at), ends[at === 0 ? 1 : 0], at);
    if (issue !== null) return { issue };
  }
  if (kinds.has('number')) {
    const end = (read: ReadEnd | null): ComparedEnd<number> | null => (read === null ? null : { ...read, at: read.value as number });
    return { kind: 'number', lo: end(ends[0]), hi: end(ends[1]) };
  }
  const end = (read: ReadEnd | null): ComparedEnd<Instant> | null => (read === null ? null : { ...read, at: instantOfValue(read.value)! });
  return { kind: 'instant', lo: end(ends[0]), hi: end(ends[1]) };
}

/** Negative, zero or positive as the low end stands below, at or above the high end; `0` when a side is open. */
function orderOf(range: ComparedRange): number {
  if (range.lo === null || range.hi === null) return 0;
  return range.kind === 'number' ? range.lo.at - range.hi!.at : compareInstants(range.lo.at, (range.hi as ComparedEnd<Instant>).at);
}

/** An end as words quote it: a number as written, a string quoted, a date as its ISO text. */
const endText = (value: unknown): string => (typeof value === 'number' ? String(value) : typeof value === 'string' ? quote(value) : (value as Date).toISOString());

/** A date of our own, at the same moment: what a caller does to theirs later reaches nothing recorded. */
const ownDate = (value: unknown): unknown => (isPlainDate(value) ? new Date(value.getTime()) : value);

/**
 * ONE END, judged and copied in ONE read of it: a plain value as itself (a
 * date as a date of our own), a marker as a fresh `{ exclusive: v }` holding
 * the value its one judgement read, or the sentence the marker rule gives.
 */
function copyEnd(end: unknown): { readonly end: unknown } | { readonly issue: string } {
  if (isPlainValue(end)) return { end: ownDate(end) };
  const judged = judgeMarker(end);
  if (judged === undefined) return { issue: ONE_BOUND };
  return 'issue' in judged ? judged : { end: { exclusive: ownDate(judged.value) } };
}

/** A caller's range, read once and copied as plain data — or the sentence that says why it cannot be. */
export type RangeCopy = { readonly ok: true; readonly range: readonly [unknown, unknown] } | { readonly ok: false; readonly issue: string };

/**
 * A CALLER'S RANGE, READ ONCE AS DATA. The pair is read through the reader the
 * meaning door uses for caller input (`../meaning/readData.ts` · `readList`:
 * no getter is called, a Proxy trap that throws is a sentence), each end is
 * judged by the marker rule in the same one read, and the answer is a COPY
 * that holds nothing of the caller's (a fresh marker, a fresh `Date`). Every
 * later question is asked of the copy, and the copy is what is recorded, so a
 * range cannot be judged as one and kept as another. Never throws.
 */
export function copyRange(range: unknown, names: EndNames = PLAIN_NAMES): RangeCopy {
  try {
    if (!Array.isArray(range) || range.length !== 2) return { ok: false, issue: NOT_A_PAIR };
    const problems = new Problems();
    const items = readList(range, 2, { subject: 'the range', path: 'range', one: 'end', many: 'ends' }, problems);
    if (problems.count > 0) return { ok: false, issue: problems.sentences()[0]! };
    if (items!.length !== 2) return { ok: false, issue: NOT_A_PAIR };
    const ends = [copyEnd(items![0]!.value), copyEnd(items![1]!.value)] as const;
    for (const at of [0, 1] as const) {
      const one = ends[at];
      if ('issue' in one) return { ok: false, issue: `${names(at)}: ${one.issue}` };
    }
    return { ok: true, range: [(ends[0] as { end: unknown }).end, (ends[1] as { end: unknown }).end] };
  } catch {
    return { ok: false, issue: 'the range could not be read: reading it threw' };
  }
}

/**
 * THE RULE FOR TWO ENDS, asked of a range that is plain data already (a
 * {@link copyRange} copy, a record's value): {@link compareRange}, then the
 * order of the ends. The sentence, or `null` for a range every door takes.
 */
export function rangeIssue(range: unknown, names: EndNames = PLAIN_NAMES): string | null {
  const compared = compareRange(range, names);
  if ('issue' in compared) return compared.issue;
  if (orderOf(compared) <= 0) return null;
  return `${names(0)} (${endText(compared.lo!.value)}) is above ${names(1)} (${endText(compared.hi!.value)}) — a range runs from its low end up to its high end; swap them`;
}

/**
 * {@link copyRange} then {@link rangeIssue}, for a door that asks both at once
 * (the agent's admission, a selection port's judge): the sentence, or `null`.
 * Never throws, whatever it is handed.
 */
export function judgeRange(range: unknown, names: EndNames = PLAIN_NAMES): string | null {
  const copy = copyRange(range, names);
  return copy.ok ? rangeIssue(copy.range, names) : copy.issue;
}

// ── the words for an end ────────────────────────────────────────────────────

/** A documented moment that names a time of day, not a date alone. */
const holdsTime = (value: unknown): boolean => typeof value === 'string' && value.length > 10 && isoInstantOf(value) !== null;

/**
 * AN END AS ITS WORDS SAY IT. A date alone is the START of its day (the rule
 * above), so where the range speaks of times of day — its other end names one
 * — a date-only end is said with the time it stands for, `2020-01-05 00:00`:
 * "up to 2020-01-05" beside "from 2020-01-04 18:00" would read as the whole
 * of the 5th. Every other value is said as it is. Asked wherever a range end
 * is put into words (`../session/orderedHistory/sentence/commitWords.ts` ·
 * `rangeWords`).
 */
export function endAsSaid<T>(value: T, range: readonly unknown[]): T | string {
  if (typeof value !== 'string' || value.length !== 10 || isoInstantOf(value) === null) return value;
  return range.some((end) => holdsTime(readEnd(end)?.value)) ? `${value} 00:00` : value;
}
