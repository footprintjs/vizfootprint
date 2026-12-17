import { isPlainValue, gotWhat } from '../plainValue.js';
import type { ExclusiveEnd } from '../types.js';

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
export const ONE_BOUND = 'each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out';

/**
 * THE ONE JUDGEMENT OF AN END THAT CLAIMS TO BE A MARKER, with ONE read of its
 * slot: `{ value }` for a well-formed marker (the value read in that one
 * read), `{ issue }` for an object that tries to be one, `undefined` for
 * anything that does not (a plain value, an array, `null`).
 */
export function judgeMarker(end: unknown): { readonly value: unknown } | { readonly issue: string } | undefined {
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
