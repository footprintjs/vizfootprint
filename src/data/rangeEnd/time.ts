import { isoInstantOf } from '../../derive/dates.js';
import { readStoredRange } from './comparison.js';
import { readEnd } from './markers.js';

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
