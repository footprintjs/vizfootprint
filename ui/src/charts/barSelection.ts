import { dateTimeOf } from 'vizfootprint/data';
import type { SelfSelectedSet } from '../contract/selection.js';
import { slotValue, type SlotRow } from '../primitives/slotValues.js';

/**
 * Outlines, pressed state and additive clicks must use the same typed values.
 * Keep off-screen selections. Drop only collisions with an identically named
 * slot that holds a different type. A mixed slot can represent either value.
 * A `Date` slot can be held as a `Date` or as ISO text, so those are never dropped.
 */
export function typedBarSet(set: SelfSelectedSet, rows: readonly SlotRow[]): SelfSelectedSet {
  if (!set.values.length) return set;
  const names = new Set<string>();
  const cells = new Set<unknown>();
  const dates = new Set<string>();
  for (const { name, cell } of rows) {
    names.add(name);
    cells.add(slotValue(name, cell));
    if (cell instanceof Date) dates.add(name);
  }
  const values = set.values.filter(value => !names.has(String(value)) || cells.has(value) || (dates.has(String(value)) && dateTimeOf(value) !== null));
  return { values, exclude: values.length > 0 && set.exclude };
}
