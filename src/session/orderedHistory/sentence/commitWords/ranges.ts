import { isPairKind, type ReadEnd, readEnd } from '../../../../data/index.js';
import type { Text } from './vocabulary.js';
import { round2, textWords } from '../scalar.js';
import { type StoredRange, lowAboveHigh, saysItsMoment, readStoredRange, DAY_START } from '../../../../data/rangeEnd.js';

/**
 * Do this kind's plain words already NAME the columns they speak about?
 *
 * True for the two-column kinds: a cell reads "price 100 – 150 and category =
 * Formal" and a neighbourhood reads "Salmonellosis and its 12 neighbours", so
 * words that prefixed the joint label ("price × category", "source ↔ target")
 * would say everything twice, or imply the label is a column.
 */
export function isSelfDescribingKind(kind: string): boolean {
  return typeof kind === 'string' && isPairKind(kind); // the library's own list of the two-column kinds, never a second spelling of it
}

/** A value a range end can be said by: a finite number or a string. */
const isSayable = (v: unknown): v is number | string => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/** One interval bound: a number rounds to 2dp, a string (an ISO date) as given. */
function boundWords(v: number | string, text: Text): string {
  return typeof v === 'number' ? String(round2(v)) : textWords(v, text);
}

/** The words of `[null, null]`, which only a record written before the rule for two ends holds: every row. */
const NO_BOUND = 'any value (no bound on either side)';
const AS_TEXT = 'compared as text';
const LOW_ABOVE_HIGH = 'keeps no row: the low end is above the high end';
const TWO_KINDS = 'keeps no row: the ends are of two kinds';

/**
 * WHAT A STORED RANGE'S WORDS ADD WHEN IT IS NOT READ AS ITS TWO ENDS SAY
 * (`../../../data/rangeEnd.ts` · `readStoredRange`, the reading both engines
 * ask): text ends are compared as text, never as dates; a low end above the
 * high end, or a number beside text, keeps no row. `undefined` for the
 * documented reading, which is every range an act door admits. Asked only of
 * ends the words can say (a string or a finite number), so a range that reads
 * as `nothing` here is a number beside a string.
 */
function readingWords(stored: StoredRange): string | undefined {
  const reversed = lowAboveHigh(stored) ? LOW_ABOVE_HIGH : undefined;
  if (stored.reads === 'text') return reversed === undefined ? AS_TEXT : `${AS_TEXT}; ${reversed}`;
  return stored.reads === 'nothing' ? TWO_KINDS : reversed;
}

/**
 * THE WORDS OF A RANGE — the one owner, for a commit's chip and sentence and
 * for a chart's range in force (`ui/src/primitives/rangeInForce.ts`).
 * Each end is kept, left out (`{ exclusive: v }`) or absent (`null`); `say`
 * prints one end's value. A closed pair reads `20 – 30`; an end that leaves
 * its value out reads by its own comparison — numbers "more than" / "less
 * than", dates "after" / "before":
 *
 * | bounds | numbers | dates |
 * |---|---|---|
 * | `[a, b]` | `20 – 30` | `2026-01-01 – 2026-02-01 00:00 UTC` |
 * | `[a, {exclusive: b}]` | `at least 20, less than 30` | `from 2026-01-01, before 2026-02-01` |
 * | `[{exclusive: a}, b]` | `more than 20, up to 30` | `after 2026-01-01 00:00 UTC, up to 2026-02-01 00:00 UTC` |
 * | both left out | `more than 20, less than 30` | `after 2026-01-01 00:00 UTC, before 2026-02-01` |
 * | `[a, null]` | `at least 150` | `at least 2026-01-01` |
 * | `[{exclusive: a}, null]` | `more than 150` | `after 2026-01-01 00:00 UTC` |
 * | `[null, b]` | `up to 150` | `up to 2026-05-31 00:00 UTC` |
 * | `[null, {exclusive: b}]` | `less than 150` | `before 2026-05-31` |
 *
 * THE WORDS SAY WHAT THE ENGINE COMPARES. A date with no time is compared as
 * one moment, 00:00 UTC of its day. On a kept high end and on a low end that
 * leaves its value out, a bare day would read as the whole day, so there the
 * moment is said, and beside an end that names a time of day too
 * (`../../../data/rangeEnd.ts` · `saysItsMoment`, always spelled `00:00 UTC`);
 * "from", "at least" and "before" a day already mean what they say. Two kept
 * ends that are one day are one moment and are said as one,
 * `2026-05-31 00:00 UTC`, never as a range of itself. The words are made
 * from the range alone and are not told what the column holds, so the moment
 * is said on every column.
 *
 * `say` IS HANDED THE END'S VALUE, AS WRITTEN, and nothing else: a chart's
 * date formatter, a host's escaping. Whatever these words add to an end (the
 * moment) or to the range (its reading) is added here, outside `say`, so a
 * caller's formatter never meets a string no column holds.
 *
 * A RANGE STORED UNDER AN OLDER READING SAYS ITS READING, after its ends
 * (`readingWords`). No act door admits one of these today; a record written
 * before the rule for two ends may hold one, and it is read as it was written:
 *
 * | stored range | words |
 * |---|---|
 * | `['Jan 5 2020', null]` | `at least Jan 5 2020 (compared as text)` |
 * | `['apple', 'banana']` | `apple – banana (compared as text)` |
 * | `[{exclusive: 'apple'}, null]` | `after apple (compared as text)` |
 * | `['banana', 'apple']` | `banana – apple (compared as text; keeps no row: the low end is above the high end)` |
 * | `[3, 1]` | `3 – 1 (keeps no row: the low end is above the high end)` |
 * | `['2026-02-01', '2026-01-01']` | `2026-02-01 – 2026-01-01 00:00 UTC (keeps no row: the low end is above the high end)` |
 * | `[1, '2020-01-05']` | `1 – 2020-01-05 (keeps no row: the ends are of two kinds)` |
 * | `[null, null]` | `any value (no bound on either side)` |
 *
 * The words follow the reading: a pair the engines read as malformed (an
 * `undefined` end, in-process only) keeps no row and has no words here.
 *
 * A pair is dated when an end's value is a string. `undefined` for anything
 * that is not a pair of such ends — the caller says that in its own words.
 */
export function rangeWords(bounds: unknown, say: (value: number | string) => string): string | undefined {
  const range = sayableRange(bounds);
  if (range === undefined) return undefined;
  if (range.stored.reads === 'every') return NO_BOUND;
  const { lo, hi, stored } = range;
  const ends = (): string => {
    if (lo !== null && hi !== null && !lo.exclusive && !hi.exclusive) {
      // one day, both ends kept, read as moments: one moment, said once
      if (lo.value === hi.value && saysItsMoment(range.bounds, 0)) return endValueWords(range, 1, say);
      return `${endValueWords(range, 0, say)} – ${endValueWords(range, 1, say)}`;
    }
    const low = lo === null ? [] : [lo.exclusive ? leftOutWords(range, 0, say) : `${range.dated && hi !== null ? 'from' : 'at least'} ${endValueWords(range, 0, say)}`];
    const high = hi === null ? [] : [hi.exclusive ? leftOutWords(range, 1, say) : `up to ${endValueWords(range, 1, say)}`];
    return [...low, ...high].join(', ');
  };
  const reading = readingWords(stored);
  return reading === undefined ? ends() : `${ends()} (${reading})`;
}

/**
 * ONE END OF A RANGE, SAID BY ITSELF — what a brush's thumb says for the end
 * it holds (`ui/src/primitives/rangeInForce.ts` · `endSaid`), in the
 * words {@link rangeWords} uses for the same end of the same range: a kept
 * end as its value (and its moment, where the range's words say it), an end
 * that leaves its value out by its own comparison ("less than 30", "after
 * 2026-01-01 00:00 UTC"). `at` is the end: 0 low, 1 high. `say` is handed the
 * end's value as written. `undefined` for an absent end and for a pair
 * {@link rangeWords} has no words for.
 */
export function rangeEndWords(bounds: unknown, at: 0 | 1, say: (value: number | string) => string): string | undefined {
  const range = sayableRange(bounds);
  const end = at === 0 ? range?.lo : range?.hi;
  if (range === undefined || end === null || end === undefined) return undefined;
  return end.exclusive ? leftOutWords(range, at, say) : endValueWords(range, at, say);
}

/** A pair of ends these words can say, with the reading both engines give it. */
interface SayableRange {
  readonly bounds: readonly unknown[];
  readonly lo: ReadEnd | null;
  readonly hi: ReadEnd | null;
  readonly stored: StoredRange;
  /** A pair is dated when an end's value is a string. */
  readonly dated: boolean;
}

/**
 * The pair, or `undefined` for anything the words cannot say: not a pair, an
 * end that is no string or finite number, or a pair the engines read as
 * malformed (it keeps no row, and no words claim otherwise).
 */
function sayableRange(bounds: unknown): SayableRange | undefined {
  if (!Array.isArray(bounds) || bounds.length !== 2) return undefined;
  const lo = readEnd(bounds[0]);
  const hi = readEnd(bounds[1]);
  if ([lo, hi].some((end) => end !== null && !isSayable(end.value))) return undefined;
  const stored = readStoredRange(bounds);
  if (stored.reads === 'malformed') return undefined;
  return { bounds, lo, hi, stored, dated: typeof lo?.value === 'string' || typeof hi?.value === 'string' };
}

/** One end's value through `say`, then the moment a date-only end is compared as, where the range says it. */
function endValueWords(range: SayableRange, at: 0 | 1, say: (value: number | string) => string): string {
  const end = (at === 0 ? range.lo : range.hi)!;
  const said = say(end.value as number | string);
  return saysItsMoment(range.bounds, at) ? `${said} ${DAY_START}` : said;
}

/** An end that leaves its value out, by its own comparison: numbers "more than" / "less than", dates "after" / "before". */
function leftOutWords(range: SayableRange, at: 0 | 1, say: (value: number | string) => string): string {
  const word = at === 0 ? (range.dated ? 'after' : 'more than') : range.dated ? 'before' : 'less than';
  return `${word} ${endValueWords(range, at, say)}`;
}

/** An interval's plain words — {@link rangeWords} with each value said as a bound; `undefined` for anything else. */
export function intervalWords(v: unknown, text: Text): string | undefined {
  return rangeWords(v, (bound) => boundWords(bound, text));
}
