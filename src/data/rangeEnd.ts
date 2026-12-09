/**
 * THE ONE READER OF A RANGE END — kept, left out, or absent (`./types.ts` ·
 * `RangeEnd`). Every consumer of an interval's two ends asks here: the row
 * test and its SQL (`./predicate.ts`), the wire reading (`./clauseFromWire.ts`),
 * the door, the words, the carriers and the charts. A second reading of the
 * marker would be a second answer to "is 30 in this range".
 *
 * The marker is `{ exclusive: v }`: a plain object (its prototype
 * `Object.prototype` or none) with exactly ONE own key, `exclusive`, a data
 * property holding one plain value that is not `null`. Anything else in that
 * shape is not a marker; the door names why ({@link endIssue}).
 */
import { isPlainValue } from './predicate.js';
import type { ExclusiveEnd } from './types.js';

/** An end, read: its value and whether the range leaves that value out. */
export interface ReadEnd {
  readonly value: unknown;
  readonly exclusive: boolean;
}

/** The one own data property `exclusive` of a plain object with nothing else, or `undefined`. */
function markerSlot(end: unknown): PropertyDescriptor | undefined {
  if (end === null || typeof end !== 'object' || Array.isArray(end)) return undefined;
  const proto: unknown = Object.getPrototypeOf(end);
  if (proto !== Object.prototype && proto !== null) return undefined;
  const keys = Reflect.ownKeys(end);
  if (keys.length !== 1 || keys[0] !== 'exclusive') return undefined;
  const slot = Object.getOwnPropertyDescriptor(end, 'exclusive')!;
  return 'value' in slot ? slot : undefined;
}

/** Is this end a well-formed `{ exclusive: v }`? */
export function isExclusiveEnd(end: unknown): end is ExclusiveEnd<unknown> {
  const slot = markerSlot(end);
  return slot !== undefined && slot.value !== null && isPlainValue(slot.value);
}

/**
 * An end as its value and whether it is left out; `null` for an absent end.
 * A value that is not a well-formed marker is read as a KEPT value, exactly as
 * every end was read before the marker existed — the door refuses the ones
 * that are not plain values ({@link endIssue}) before any of them is recorded.
 */
export function readEnd(end: unknown): ReadEnd | null {
  if (end === null || end === undefined) return null;
  return isExclusiveEnd(end) ? { value: end.exclusive, exclusive: true } : { value: end, exclusive: false };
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
  if (end === null || isPlainValue(end) || isExclusiveEnd(end)) return null;
  const slot = markerSlot(end);
  if (slot !== undefined) {
    return slot.value === null
      ? 'an end that leaves its value out holds one value, never null — send null alone for no bound on that side'
      : 'an end that leaves its value out holds one plain value (a string, number, boolean or date)';
  }
  if (end !== null && typeof end === 'object' && !Array.isArray(end) && Object.hasOwn(end, 'exclusive')) {
    return 'an end that leaves its value out is { exclusive: value } with no other key';
  }
  return 'each bound of a range is one plain value, null for no bound, or { exclusive: value } to leave that value out';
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
