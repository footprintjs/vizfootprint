/**
 * THE ONE READER OF A RANGE END — kept, left out, or absent (`./types.ts` ·
 * `RangeEnd`) — AND THE ONE OWNER OF A RANGE'S TWO ENDS. Every consumer of an
 * interval's two ends asks here: the row test and its SQL (`./predicate.ts`),
 * the wire reading (`./clauseFromWire.ts`), the selection ports' judge, the
 * session's door, replay and restore, the agent's admission, the words, the
 * carriers and the charts. A second reading would be a second answer to "is
 * 30 in this range".
 *
 * TWO QUESTIONS, TWO FUNCTIONS, never mixed up:
 *
 * 1. MAY A NEW ACT LAND THIS RANGE? ({@link newRangeIssue}, {@link judgeNewRange};
 *    asked by the session's `filter` and cell doors and the agent's admission,
 *    of a copy read once, {@link copyRange} / {@link copyCellValues}):
 *   - a range is a pair, `[low, high]`; `null` on one side is no bound there,
 *     never on both;
 *   - an end holds a NUMBER, finite, or a MOMENT: a date string in one of the
 *     documented ISO 8601 spellings (`../derive/dates.ts` ·
 *     `ISO_INSTANT_PATTERN`, the library's one reader of a date string) or a
 *     real `Date`; both ends hold the same kind;
 *   - the low end is not above the high end. Equal ends are one value (kept
 *     by both, or by none when an end leaves it out).
 *
 * 2. HOW IS A STORED RANGE READ? ({@link readStoredRange}; asked by the memory
 *    engine, the SQL an engine runs, and the ports' judge — so by `replay`,
 *    `replayLog` and a checkpoint's restore). A record keeps what an earlier
 *    door admitted, and it is read as it was written, never refused for a
 *    shape that door took: a saved session always reopens.
 *   - both ends moments (or one `null`): moments, compared as instants, never
 *     as text — `2020-01-05` (the start of that day, in UTC) is the same
 *     moment as `2020-01-05T00:00:00Z` and as `2020-01-05 00:00`, and
 *     `2020-01-05T20:00:00-05:00` is after `2020-01-06T00:30:00+01:00`;
 *   - finite numbers: numbers (a low end above the high end keeps no row);
 *   - strings that are not all documented moments: TEXT, compared as text in
 *     both engines, as every version before this rule compared them. Only
 *     ranges recorded before the rule hold one; no new act can make one;
 *   - `[null, null]`: no bound on either side, every row;
 *   - anything else a door once took (a boolean end, a number beside a
 *     string, a number that is not finite): no row;
 *   - only a clause no door could have written — not a pair, a marker with
 *     another key, an end that is no plain value — is MALFORMED: its sentence,
 *     which the ports' judge refuses with and the engines keep no row for.
 *
 * The marker is `{ exclusive: v }`, and it is exactly what a saved copy of
 * the record keeps: a plain object (its prototype `Object.prototype` or none)
 * with ONE own key, `exclusive`, an ordinary ENUMERABLE data property holding
 * one plain value that is not `null`, and a number only when it is finite (a
 * JSON log writes NaN and ±Infinity as `null`). Anything else in that shape is
 * not a marker; the door names why ({@link endIssue}).
 */
export { type ReadEnd, isExclusiveEnd, readEnd, holdsExclusiveEnd, endIssue, endFault, sameRange } from './rangeEnd/markers.js';
export {
  type ComparedEnd, type EndNames, CELL_SIDE, instantOfValue, momentOf, momentOrder,
  textOrder, type StoredRange, readStoredRange, lowAboveHigh, storedRangeIssue,
  newRangeIssue,
} from './rangeEnd/comparison.js';
export { type RangeCopy, copyRange, judgeNewRange, type CellCopy, copyCellValues } from './rangeEnd/copy.js';
export { DAY_START, saysItsMoment } from './rangeEnd/time.js';
