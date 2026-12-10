/**
 * A VALUE ASKED ON A DATE AXIS, as the scale's number. No second date parser:
 * the library's one reader of a date cell decides it.
 *
 * - A number is an epoch in milliseconds, as the chart's scale holds it.
 * - A string is placed only when it names a moment by the library's one
 *   reader of a date cell (`momentOf`, `vizfootprint/def`, the rule a range
 *   compares its ends by and every chart places its rows by): `2024-02-30`,
 *   `March 3, 2024` and `2024` name no moment, so they are not placeable here,
 *   and `2024-01-05T10:00` is placed at 10:00 UTC in every zone.
 *
 * WHY NOT A LENIENT PARSER. `Date.parse` rolls `2024-02-30` forward to 1 March,
 * reads text that is not ISO 8601 wherever the engine does, and reads a
 * date-time with no zone in the machine's zone. A place for any of those would
 * be a guess, and one no range could select.
 */
import { momentOf } from 'vizfootprint/def';
import type { LocateValue } from '../../contract/locate.js';

export function dateValue(value: LocateValue): number | null {
  if (typeof value === 'number') return value;
  return momentOf(value);
}
