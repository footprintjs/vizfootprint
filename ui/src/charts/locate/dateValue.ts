/**
 * A VALUE ASKED ON A DATE AXIS, as the scale's number. No second date parser:
 * two readers the library already has decide it.
 *
 * - A number is an epoch in milliseconds, as the chart's scale holds it.
 * - A string is placed only when it is an ISO date that exists, by the
 *   library's one reader of what a date is (`epochDayOf`, `vizfootprint/def`):
 *   `2024-02-30`, `March 3, 2024` and `2024` are not dates there, so they are
 *   not placeable here. It is then placed at the instant the chart's own
 *   reader gives (`epochOf`, the call every chart places its rows by), and only
 *   when that reader reads it too (`2024-01-01T25:00` has no instant).
 *
 * WHY NOT `epochOf` ALONE. It is `Date.parse`, which rolls `2024-02-30` forward
 * to 1 March and reads text that is not ISO-8601 wherever the engine does. A
 * place for a day that does not exist would be a guess.
 */
import { epochDayOf } from 'vizfootprint/def';
import type { LocateValue } from '../../contract/locate.js';
import { epochOf } from '../../primitives/scales.js';

export function dateValue(value: LocateValue): number | null {
  if (typeof value === 'number') return value;
  return epochDayOf(value) === null ? null : epochOf(value);
}
