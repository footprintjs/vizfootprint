import { type ReadEnd, endFault, readEnd } from './markers.js';
import { type Instant, isoInstantOf, compareInstants, ISO_INSTANT_EXAMPLES } from '../../derive/dates.js';
import { isPlainDate, timeOf } from '../plainValue.js';
import { quote } from '../../name/quote.js';

// ── a range's two ends ──────────────────────────────────────────────────────

/** One end as it compares: its value, whether the range leaves it out, and where it stands. */
export interface ComparedEnd<T> extends ReadEnd {
  readonly at: T;
}

/** How a door names an end in its sentences: `the low end` (the default), `the low end of the range`, … */
export type EndNames = (at: 0 | 1) => string;

export const PLAIN_NAMES: EndNames = (at) => (at === 0 ? 'the low end' : 'the high end');

export const NOT_A_PAIR = 'it is not a pair of two ends';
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

/** The spelling `Date` gives a year outside 0001 to 9999: `+012000-01-01T00:00:00.000Z`. */
const FAR_YEAR = /^[+-]/;

/**
 * THE `Date` A VALUE NAMES, as its time, or `null` when it names none. The rule a selected value is compared with a
 * `Date` cell by: a real `Date` names itself at any year, and ISO 8601 text names the moment it writes. Text finer
 * than a millisecond names no `Date`, because a `Date` cannot hold it.
 */
export function dateTimeOf(value: unknown): number | null {
  if (typeof value === 'string') {
    if (FAR_YEAR.test(value)) {
      const far = Date.parse(value);
      return Number.isFinite(far) && new Date(far).toISOString() === value ? far : null;
    }
    const at = isoInstantOf(value);
    return at !== null && at.us === 0 ? at.ms : null;
  }
  const time = isPlainDate(value) ? timeOf(value) : NaN;
  return Number.isFinite(time) ? time : null;
}

/** A value as a saved record holds it: a real `Date` is its ISO text, and every other value is itself. */
export function asSaved(value: unknown): unknown {
  return typeof value === 'object' && dateTimeOf(value) !== null ? (value as Date).toISOString() : value;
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
