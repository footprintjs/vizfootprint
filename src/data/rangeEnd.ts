/**
 * THE ONE READER OF A RANGE END — kept, left out, or absent (`./types.ts` ·
 * `RangeEnd`) — AND THE ONE OWNER OF A RANGE'S TWO ENDS. Every consumer of an
 * interval's two ends asks here: the row test and its SQL (`./predicate.ts`),
 * the wire reading (`./clauseFromWire.ts`), the selection ports' judge, the
 * session's door, replay and restore, the agent's admission, the words, the
 * carriers and the charts. A second reading would be a second answer to "is
 * 30 in this range".
 *
 * TWO QUESTIONS, TWO FUNCTIONS, never mixed up:
 *
 * 1. MAY A NEW ACT LAND THIS RANGE? ({@link newRangeIssue}, {@link judgeNewRange};
 *    asked by the session's `filter` and cell doors and the agent's admission,
 *    of a copy read once, {@link copyRange} / {@link copyCellValues}):
 *   - a range is a pair, `[low, high]`; `null` on one side is no bound there,
 *     never on both;
 *   - an end holds a NUMBER, finite, or a MOMENT: a date string in one of the
 *     documented ISO 8601 spellings (`../derive/dates.ts` ·
 *     `ISO_INSTANT_PATTERN`, the library's one reader of a date string) or a
 *     real `Date`; both ends hold the same kind;
 *   - the low end is not above the high end. Equal ends are one value (kept
 *     by both, or by none when an end leaves it out).
 *
 * 2. HOW IS A STORED RANGE READ? ({@link readStoredRange}; asked by the memory
 *    engine, the SQL an engine runs, and the ports' judge — so by `replay`,
 *    `replayLog` and a checkpoint's restore). A record keeps what an earlier
 *    door admitted, and it is read as it was written, never refused for a
 *    shape that door took: a saved session always reopens.
 *   - both ends moments (or one `null`): moments, compared as instants, never
 *     as text — `2020-01-05` (the start of that day, in UTC) is the same
 *     moment as `2020-01-05T00:00:00Z` and as `2020-01-05 00:00`, and
 *     `2020-01-05T20:00:00-05:00` is after `2020-01-06T00:30:00+01:00`;
 *   - finite numbers: numbers (a low end above the high end keeps no row);
 *   - strings that are not all documented moments: TEXT, compared as text in
 *     both engines, as every version before this rule compared them. Only
 *     ranges recorded before the rule hold one; no new act can make one;
 *   - `[null, null]`: no bound on either side, every row;
 *   - anything else a door once took (a boolean end, a number beside a
 *     string, a number that is not finite): no row;
 *   - only a clause no door could have written — not a pair, a marker with
 *     another key, an end that is no plain value — is MALFORMED: its sentence,
 *     which the ports' judge refuses with and the engines keep no row for.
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
import { gotWhat, isPlainDate, isPlainValue } from './plainValue.js';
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

/** {@link endIssue} with what the end is instead (`… — got a bigint`), the way every door says it; `null` for a good end. */
export function endFault(end: unknown): string | null {
  const issue = endIssue(end);
  return issue === null ? null : `${issue} — got ${gotWhat(end)}`;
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

// ── a range's two ends ──────────────────────────────────────────────────────

/** One end as it compares: its value, whether the range leaves it out, and where it stands. */
export interface ComparedEnd<T> extends ReadEnd {
  readonly at: T;
}

/** How a door names an end in its sentences: `the low end` (the default), `the low end of the range`, … */
export type EndNames = (at: 0 | 1) => string;

const PLAIN_NAMES: EndNames = (at) => (at === 0 ? 'the low end' : 'the high end');

const NOT_A_PAIR = 'it is not a pair of two ends';
const BOTH_NULL = 'both ends are null';
const MIXED = 'one end is a number and the other a date string';
/** The cell door's sentence for a side that is neither one plain value nor a pair of ends (`./predicate.ts` · `notOnePlainValue` says it too). */
export const CELL_SIDE = 'each side of a cell is one plain value or a [low, high] pair of range ends';

/** A moment, read off a value: a documented date string, or a real `Date` inside the years that spelling holds. */
export function instantOfValue(value: unknown): Instant | null {
  if (typeof value === 'string') return isoInstantOf(value);
  return isPlainDate(value) && Number.isFinite(value.getTime()) ? isoInstantOf(value.toISOString()) : null;
}

/**
 * THE MOMENT A CELL NAMES, as whole milliseconds since 1970-01-01 UTC, or
 * `null` when it names none. The ONE reader of a date cell: a range compares
 * by it ({@link instantOfValue}), and so does every chart that places, counts
 * or bins a date, the fold of a date domain and the window judge. So what a
 * chart draws, counts and selects is one reading, in every zone.
 *
 * It is {@link instantOfValue}, not a second rule: an ISO 8601 spelling
 * (`2020-01-05` is 00:00 UTC that day; a date-time with no zone is UTC), or a
 * real `Date` in the years 0001 to 9999. `Jan 5 2020`, `2026/01/04` and
 * `2024-02-30` name no moment. Digits below a millisecond are dropped (the
 * millisecond the moment falls in), because a chart's axis counts in
 * milliseconds; a range still compares them exactly.
 */
export function momentOf(cell: unknown): number | null {
  const at = instantOfValue(cell);
  return at === null ? null : at.ms;
}

/**
 * THE ORDER OF TWO DATE CELLS by the rule a range compares its ends by —
 * exact, digits below a millisecond and all (`…00.0001Z` is before
 * `…00.0009Z`, though {@link momentOf} gives both one millisecond): negative,
 * zero or positive; `null` when either names no moment.
 */
export function momentOrder(a: unknown, b: unknown): number | null {
  const [x, y] = [instantOfValue(a), instantOfValue(b)];
  return x === null || y === null ? null : compareInstants(x, y);
}

/**
 * The two ends of a pair that is plain data, read by the marker rule: each
 * `null` when absent, or the sentence (with what the end is instead) for the
 * first end no door could have written.
 */
function endsOf(bounds: unknown, names: EndNames): { readonly ends: readonly [ReadEnd | null, ReadEnd | null] } | { readonly issue: string } {
  if (!Array.isArray(bounds) || bounds.length !== 2) return { issue: NOT_A_PAIR };
  const pair = [bounds[0] as unknown, bounds[1] as unknown] as const;
  for (const at of [0, 1] as const) {
    const fault = endFault(pair[at]);
    if (fault !== null) return { issue: `${names(at)}: ${fault}` };
  }
  return { ends: [readEnd(pair[0]), readEnd(pair[1])] };
}

// ── 1. the stored range, read as it was written ──────────────────────────────

/** Text as a stored range of text compares it: the language's own string order, the order every earlier version used. */
export const textOrder = (v: string, bound: string): number => (v < bound ? -1 : v > bound ? 1 : 0);

/**
 * A STORED RANGE, AS IT READS (rule 2 in the header): the kind its ends
 * compare as, each end or `null` for no bound on that side; `every` row for
 * `[null, null]`; `nothing` for a shape that keeps no row; `malformed` with
 * the sentence for a clause no door could have written.
 */
export type StoredRange =
  | { readonly reads: 'number'; readonly lo: ComparedEnd<number> | null; readonly hi: ComparedEnd<number> | null }
  | { readonly reads: 'instant'; readonly lo: ComparedEnd<Instant> | null; readonly hi: ComparedEnd<Instant> | null }
  | { readonly reads: 'text'; readonly lo: ComparedEnd<string> | null; readonly hi: ComparedEnd<string> | null }
  | { readonly reads: 'every' }
  | { readonly reads: 'nothing' }
  | { readonly reads: 'malformed'; readonly issue: string };

/**
 * HOW A STORED RANGE IS READ — a record's, a clause an engine runs, a log a
 * replay lands. Never the question a new act asks ({@link newRangeIssue}):
 * this one takes every shape an earlier door admitted. Reads the pair in
 * place, so it is for plain data (a record, a copy).
 */
export function readStoredRange(bounds: unknown): StoredRange {
  const read = endsOf(bounds, PLAIN_NAMES);
  if ('issue' in read) return { reads: 'malformed', issue: read.issue };
  const [lo, hi] = read.ends;
  if (lo === null && hi === null) return { reads: 'every' };
  const present = [lo, hi].filter((end): end is ReadEnd => end !== null);
  const each = <T>(at: (value: unknown) => T) => {
    const end = (one: ReadEnd | null): ComparedEnd<T> | null => (one === null ? null : { ...one, at: at(one.value) });
    return { lo: end(lo), hi: end(hi) };
  };
  if (present.every((end) => typeof end.value === 'number' && Number.isFinite(end.value))) return { reads: 'number', ...each((v) => v as number) };
  if (present.every((end) => instantOfValue(end.value) !== null)) return { reads: 'instant', ...each((v) => instantOfValue(v)!) };
  if (present.every((end) => typeof end.value === 'string')) return { reads: 'text', ...each((v) => v as string) };
  return { reads: 'nothing' };
}

/**
 * IS THE LOW END ABOVE THE HIGH END, by the comparison the range reads as —
 * numbers, moments or text? Such a range keeps no row in either engine. Only
 * a stored range can be one: the rule for a new act refuses it
 * ({@link newRangeIssue}). `false` for every other reading and for a range
 * with an end absent.
 */
export function lowAboveHigh(read: StoredRange): boolean {
  switch (read.reads) {
    case 'number':
      return read.lo !== null && read.hi !== null && read.lo.at > read.hi.at;
    case 'instant':
      return read.lo !== null && read.hi !== null && compareInstants(read.lo.at, read.hi.at) > 0;
    case 'text':
      return read.lo !== null && read.hi !== null && textOrder(read.lo.at, read.hi.at) > 0;
    default:
      return false;
  }
}

/** The sentence a port refuses a stored range with: only a MALFORMED one ({@link readStoredRange}); `null` for every range a door could have written. */
export function storedRangeIssue(bounds: unknown): string | null {
  const read = readStoredRange(bounds);
  return read.reads === 'malformed' ? read.issue : null;
}

// ── 2. a new act's range, judged ─────────────────────────────────────────────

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
    return `${name} is infinite (${value > 0 ? 'Infinity' : '-Infinity'}) — a bound is a finite number, with null for no bound on that side${example}`;
  }
  if (instantOfValue(value) !== null) return null;
  return typeof value === 'string'
    ? `${name} is ${quote(value)}, which is not a date this library reads — write it in ISO 8601, for example ${ISO_INSTANT_EXAMPLES}`
    : `${name} is a date outside the years 0001 to 9999`;
}

/** An end as words quote it: a number as written, a string quoted, a date as its ISO text. */
const endText = (value: unknown): string => (typeof value === 'number' ? String(value) : typeof value === 'string' ? quote(value) : (value as Date).toISOString());

/**
 * MAY A NEW ACT LAND THIS RANGE? (rule 1 in the header), asked of a range that
 * is plain data already — a {@link copyRange} copy. The sentence, or `null`
 * for a range every act door takes. A STORED range is never asked this:
 * {@link readStoredRange} reads it.
 */
export function newRangeIssue(range: unknown, names: EndNames = PLAIN_NAMES): string | null {
  const read = endsOf(range, names);
  if ('issue' in read) return read.issue;
  const ends = read.ends;
  for (const at of [0, 1] as const) {
    const value = ends[at]?.value;
    if (typeof value === 'boolean') return `${names(at)} holds ${String(value)}, which is neither a number nor an ISO date string`;
  }
  const kinds = new Set(ends.flatMap((end) => (end === null ? [] : [typeof end.value === 'number' ? 'number' : 'instant'])));
  if (kinds.size === 2) return MIXED;
  if (kinds.size === 0) return BOTH_NULL;
  for (const at of [0, 1] as const) {
    const end = ends[at];
    const issue = end === null ? null : valueIssue(end.value, names(at), ends[at === 0 ? 1 : 0], at);
    if (issue !== null) return issue;
  }
  const [lo, hi] = ends;
  if (lo === null || hi === null) return null;
  const above = kinds.has('number') ? (lo.value as number) > (hi.value as number) : compareInstants(instantOfValue(lo.value)!, instantOfValue(hi.value)!) > 0;
  return above ? `${names(0)} (${endText(lo.value)}) is above ${names(1)} (${endText(hi.value)}) — a range runs from its low end up to its high end; swap them` : null;
}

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
  const issue = judged === undefined ? ONE_BOUND : 'issue' in judged ? judged.issue : undefined;
  return issue === undefined ? { end: { exclusive: ownDate((judged as { value: unknown }).value) } } : { issue: `${issue} — got ${gotWhat(end)}` };
}

/**
 * A caller's range, read once and copied as plain data — or the sentence that
 * says why it cannot be, and whether the fault is the range's SHAPE (not a
 * pair, an end no door takes) or the READING of it (a getter, a hole, a trap).
 */
export type RangeCopy =
  | { readonly ok: true; readonly range: readonly [unknown, unknown] }
  | { readonly ok: false; readonly issue: string; readonly fault: 'shape' | 'read' };

const READ_THREW = 'the range could not be read: reading it threw';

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
    if (!Array.isArray(range)) return { ok: false, issue: NOT_A_PAIR, fault: 'shape' };
    // a pair is TWO ends: its own `length` slot, read as data (no getter, no `get` trap), says so before any end is read
    if (Reflect.getOwnPropertyDescriptor(range, 'length')?.value !== 2) return { ok: false, issue: NOT_A_PAIR, fault: 'shape' };
    const problems = new Problems();
    const items = readList(range, 2, { subject: 'the range', path: 'range', one: 'end', many: 'ends' }, problems);
    if (problems.count > 0) return { ok: false, issue: problems.sentences()[0]!, fault: 'read' };
    if (items!.length !== 2) return { ok: false, issue: NOT_A_PAIR, fault: 'shape' };
    const ends = [copyEnd(items![0]!.value), copyEnd(items![1]!.value)] as const;
    for (const at of [0, 1] as const) {
      const one = ends[at];
      if ('issue' in one) return { ok: false, issue: `${names(at)}: ${one.issue}`, fault: 'shape' };
    }
    return { ok: true, range: [(ends[0] as { end: unknown }).end, (ends[1] as { end: unknown }).end] };
  } catch {
    return { ok: false, issue: READ_THREW, fault: 'read' };
  }
}

/**
 * {@link copyRange} then {@link newRangeIssue}, for an act door that asks both
 * at once (the agent's admission): the sentence, or `null`. Never throws,
 * whatever it is handed.
 */
export function judgeNewRange(range: unknown, names: EndNames = PLAIN_NAMES): string | null {
  const copy = copyRange(range, names);
  return copy.ok ? newRangeIssue(copy.range, names) : copy.issue;
}

/** A cell's two sides, read once: the plain copy, or the sentence. */
export type CellCopy = { readonly ok: true; readonly values: readonly [unknown, unknown] } | { readonly ok: false; readonly issue: string };

/**
 * A CELL'S TWO SIDES, READ ONCE AS DATA — the cell door's {@link copyRange}.
 * `values` is read through `readList`, each side once: one plain value (a
 * date of our own), or a range side copied by {@link copyRange}. The copy is
 * what the door judges, stores and commits. A side that is neither keeps the
 * door's own sentence ({@link CELL_SIDE}, `— got …`); a side that cannot be
 * read is named (`the x side: …`). Never throws. A range side is judged by
 * the rule for a new act after this ({@link newRangeIssue}).
 */
export function copyCellValues(values: unknown, names: EndNames = PLAIN_NAMES): CellCopy {
  try {
    const problems = new Problems();
    const items = readList(values, 2, { subject: "the cell's value", path: 'values', one: 'side', many: 'sides' }, problems);
    if (problems.count > 0) return { ok: false, issue: problems.sentences()[0]! };
    if (items!.length !== 2) return { ok: false, issue: "a cell's value is a pair, [x side, y side]" };
    const copy: unknown[] = [];
    for (const { index, value: side } of items!) {
      if (isPlainValue(side)) {
        copy.push(ownDate(side));
        continue;
      }
      if (!Array.isArray(side)) return { ok: false, issue: `${CELL_SIDE} — got ${gotWhat(side)}` };
      const range = copyRange(side, names);
      if (!range.ok) return { ok: false, issue: range.fault === 'shape' ? `${CELL_SIDE} — got an array` : `the ${index === 0 ? 'x' : 'y'} side: ${range.issue}` };
      copy.push(range.range);
    }
    return { ok: true, values: [copy[0], copy[1]] };
  } catch {
    return { ok: false, issue: "the cell's value could not be read: reading it threw" };
  }
}

// ── the words for an end ────────────────────────────────────────────────────

/** A documented moment that names a time of day, not a date alone. */
const holdsTime = (value: unknown): boolean => typeof value === 'string' && value.length > 10 && isoInstantOf(value) !== null;

/** A documented date alone: its ten characters, no time of day. */
const isDateAlone = (value: unknown): value is string => typeof value === 'string' && value.length === 10 && isoInstantOf(value) !== null;

/**
 * THE MOMENT A DATE WITH NO TIME IS COMPARED AS, in the words that follow its
 * day: `2026-05-31 00:00 UTC`. One spelling, wherever a day gains its moment.
 */
export const DAY_START = '00:00 UTC';

/**
 * DOES THIS END OF THE RANGE SAY ITS MOMENT? A date alone is compared as ONE
 * MOMENT, 00:00 UTC of its day ({@link DAY_START}). Its bare day is said
 * wherever the day means what a reader takes it to mean, and the moment is
 * added where it does not. `true` for a date-only end of a range read as
 * moments ({@link readStoredRange}), when one of these holds:
 *
 * - it is a KEPT HIGH end — "up to 2026-05-31" keeps the first moment of the
 *   31st and nothing after it, so a cell at 10:00 that day is left out;
 * - it is a LOW end that LEAVES ITS VALUE OUT — "after 2026-01-01" keeps
 *   every moment of the 1st but its first, so a cell at 10:00 that day is kept;
 * - the OTHER end names a time of day — the range speaks of times, and
 *   "from 2020-01-05" beside "up to 2020-01-06T18:00" is the start of the 5th;
 * - the two ends are ONE day, both kept — the range is that one moment.
 *
 * "At least" or "from" a day and "before" a day already mean what they say.
 * The bare day would be true on those ends only for a column that holds no
 * time of day, and the words are made from the range alone: nothing they are
 * handed says what the column holds. So the moment is said on every column.
 *
 * The answer is about the range, never about how an end is printed: the
 * caller prints the end's VALUE as it prints any value (its own formatter is
 * handed the value as written) and the owner of range words adds the moment
 * after it. `false` for a range compared as text or as numbers, for an end
 * that names its own time, and for an absent end.
 */
export function saysItsMoment(range: readonly unknown[], at: 0 | 1): boolean {
  if (readStoredRange(range).reads !== 'instant') return false;
  const end = readEnd(range[at]);
  if (end === null || !isDateAlone(end.value)) return false;
  const other = readEnd(range[at === 0 ? 1 : 0]);
  if (at === 0 ? end.exclusive : !end.exclusive) return true;
  if (other === null) return false;
  return holdsTime(other.value) || (!end.exclusive && !other.exclusive && other.value === end.value);
}
