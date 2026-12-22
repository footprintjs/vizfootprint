/**
 * A HELD VALUE AGAINST A DRAWN ONE. A mark is named by text, and a held value is compared with it by text. A `Date`
 * is the exception: its text stops at the second, and a saved record holds it as ISO text. So a `Date` is compared
 * by its moment, the rule the library finds its rows by (`vizfootprint/data` · `dateTimeOf`).
 */
import { dateTimeOf } from 'vizfootprint/data';
import type { SelfSelectedSet } from '../contract/selection.js';
import type { SlotRow } from './slotValues.js';

/** Is the held value the one a mark stands for? By text, and a `Date` by its moment, however the held one is written. */
export function sameValue(held: unknown, value: unknown): boolean {
  if (value instanceof Date && held instanceof Date) return Object.is(held.getTime(), value.getTime());
  return String(held) === String(value) || (value instanceof Date && dateTimeOf(held) === value.getTime());
}

/**
 * The set by the names the marks are drawn under, for outlines and pressed state: a held value that names a drawn
 * date becomes that mark's name. Every other value stays as it is held. What is sent is never read from here.
 */
export function setAsDrawn(set: SelfSelectedSet, rows: readonly SlotRow[]): SelfSelectedSet {
  if (set.values.length === 0) return set;
  const names = new Map<number | null, Set<string>>();
  for (const { name, cell } of rows) {
    if (!(cell instanceof Date)) continue;
    const at = dateTimeOf(cell);
    if (at !== null) names.set(at, (names.get(at) ?? new Set()).add(name));
  }
  if (names.size === 0) return set;
  // a held `Date` is only ever a moment: its text would also name a mark standing for another moment of that second
  return { ...set, values: set.values.flatMap((held) => [...(names.get(dateTimeOf(held)) ?? []), ...(held instanceof Date ? [] : [held])]) };
}
