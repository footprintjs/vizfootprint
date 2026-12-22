/**
 * WHAT A PRESS ON ONE VALUE ASKS FOR, read against the set in force. It has one owner: every chart, and every
 * drawing a session is bound to, answers a press from here. Nothing here reads a session or a chart.
 */
import { dateTimeOf } from '../../data/rangeEnd.js';
import type { ChartEmission } from '../emission.js';
import { matchEmission } from './emission.js';

/** The values in force on one field, and whether they are kept or left out. */
export interface PressedSet {
  readonly values: readonly unknown[];
  readonly exclude: boolean;
}

/** Is the held value the one a mark stands for? By text, and a `Date` by its moment, however the held one is written. */
export function sameValue(held: unknown, value: unknown): boolean {
  if (value instanceof Date && held instanceof Date) return Object.is(held.getTime(), value.getTime());
  return String(held) === String(value) || (value instanceof Date && dateTimeOf(held) === value.getTime());
}

/** The R3 point emission for a DATA value on a field. `null` clears it. */
export function pointEmission(field: string, value: unknown): ChartEmission {
  return { rawValue: value, encoding: { kind: 'point', field } };
}

/**
 * A press with Shift, Ctrl or ⌘: a value in the set leaves it, any other joins it, and the set keeps its polarity.
 * The last one leaving emits the CLEARED match (`rawValue: null`). The set stays TYPED: membership is by
 * {@link sameValue}, the values that stay keep their own type, and so does the one added.
 */
export function toggleInSetEmission(field: string, value: unknown, current: PressedSet): ChartEmission {
  const rest = current.values.filter((held) => !sameValue(held, value));
  const next = rest.length < current.values.length ? rest : [...current.values, value];
  return matchEmission(field, next.length === 0 ? null : next, current.exclude);
}

/**
 * A PLAIN press: on a member of an EXCLUDE set it takes that member out (a press that reads as "select" never flips
 * the polarity), on the single kept value it clears, and anywhere else it selects that one value, a point.
 */
export function clickEmission(field: string, value: unknown, current: PressedSet): ChartEmission {
  const member = current.values.some((held) => sameValue(held, value));
  if (current.exclude && member) return toggleInSetEmission(field, value, current);
  return pointEmission(field, member && current.values.length === 1 ? null : value);
}
