/**
 * PICKING A BAR WHOSE CATEGORY IS A DATE. A point or a set compares a cell's own
 * value, and no two Date objects are the same value. A range compares moments. One
 * date is therefore recorded as the range that starts and ends at its moment, and
 * a selection can hold one date at a time.
 */
import { momentOf } from 'vizfootprint/data';
import type { ChartEmission } from 'vizfootprint/selection';
import type { RenderSelection } from '../../contract/types.js';
import { selfSelectedRange } from '../../contract/selection.js';
import type { BarDatum } from '../barProps.js';

/** The range holding exactly this date, or undefined for a date no range can name (outside the years 0001 to 9999). */
function rangeOf(date: Date): readonly [string, string] | undefined {
  if (momentOf(date) === null) return undefined;
  const at = date.toISOString();
  return [at, at];
}

/** The label of the date bar the view's own selection holds: both ends of its range stand at that moment, however they are written. */
export function selectedDateBar(selection: RenderSelection | undefined, field: string, bars: readonly BarDatum[]): string | undefined {
  const own = selection && selfSelectedRange(selection);
  if (!own || own.field !== field) return undefined;
  return bars.find(({ cell }) => cell instanceof Date && own.bounds.every((end) => momentOf(end) === cell.getTime()))?.category;
}

export const SEVERAL_DATES = 'a selection holds one date at a time, so nothing was selected; press one bar without a modifier key to select its date';
export const DATE_OUT_OF_RANGE = 'this date is outside the years 0001 to 9999, so it cannot be selected';

/** What a press on a date bar records, or the sentence to say when it records nothing. A press on the selected date clears it. */
export function dateBarPress(field: string, date: Date, held: { readonly this: boolean; readonly other: boolean }, additive: boolean):
  { readonly emission: ChartEmission } | { readonly note: string } {
  const range = rangeOf(date);
  if (range === undefined) return { note: DATE_OUT_OF_RANGE };
  if (additive && held.other) return { note: SEVERAL_DATES };
  return { emission: { rawValue: held.this ? null : (range as unknown as [number, number]), encoding: { kind: 'interval', field } } };
}
