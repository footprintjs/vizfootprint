import type { ResolvedDomain } from './domains.js';
import { momentOf } from '../data/rangeEnd.js';
import { dateOrderOf, type DateOrderConflict, type ReadDateString } from './dateOrder.js';

/**
 * `[earliest, latest]` over the dates in the cells, compared as INSTANTS and
 * answered in the cells' own spelling.
 *
 * WHY INSTANTS AND NOT TEXT. The fold used to compare the strings, which is
 * chronological order only when the cells' spellings and their instants have
 * the same order. A column that mixes spellings need not:
 * `'2026-04-01T23:00-05:00'` sorts before `'2026-04-02T01:00Z'` as text and
 * is three hours AFTER it. So the fold compares the moment each cell names,
 * read by the ONE reader of a date cell (`../data/rangeEnd.ts` · `momentOf`),
 * the rule a range compares by and every chart places a date by. A span folded
 * any other way could leave a row the chart draws outside its own axis.
 *
 * THE ANSWER IS STILL THE CELL AS WRITTEN: the earliest and the latest cell,
 * untouched. On equal moments the first one read is kept.
 *
 * THE READING IS THE RANGE'S: a date with no time is 00:00 UTC that day, a
 * date-time with no zone is UTC, in every zone the fold runs in. Text that is
 * not one of the documented ISO 8601 spellings (`Jan 5 2020`, `2026/01/04`),
 * or names a day its month does not have (`2026-02-30`), names no moment: it
 * is an absence here, as a chart cannot place it and no range selects it.
 *
 * A `Date` OBJECT enters the DOMAIN as its own ISO spelling (not the text witness). The engines hand ISO strings
 * for a date column, but a def can be written in TypeScript and an adapter can
 * answer with real Dates — and a dropped Date is worse than no domain: mixed
 * with strings it leaves a domain that EXCLUDES rows the frame is drawing. An
 * invalid Date, or one outside the years 0001 to 9999, is an absence like any
 * other.
 *
 * A positive dateOrder fact concerns only original parseable string occurrences
 * in this read. The same parsed cells feed the witness without another read or
 * parser pass; absence of the fact is not a claim about unseen cells or bounds.
 */
export function temporal(cells: readonly unknown[]): ResolvedDomain | undefined {
  let lo: { readonly at: number; readonly as: string } | undefined;
  let hi: { readonly at: number; readonly as: string } | undefined;
  const strings: ReadDateString[] = [];
  for (const cell of cells) {
    const when = instantOf(cell);
    if (when === undefined) continue;
    if (typeof cell === 'string') strings.push(when);
    if (lo === undefined || when.at < lo.at) lo = when;
    if (hi === undefined || when.at > hi.at) hi = when;
  }
  if (lo === undefined || hi === undefined) return undefined;
  const dateOrder = dateOrderOf(strings);
  return { scale: 'temporal', domain: [lo.as, hi.as], ...(dateOrder === undefined ? {} : { dateOrder }) };
}

/** One cell as a date the fold can compare: the instant it is, and the spelling it is answered in. `undefined` for one no date can be read from. */
function instantOf(cell: unknown): { readonly at: number; readonly as: string } | undefined {
  const at = momentOf(cell);
  if (at === null) return undefined;
  return { at, as: typeof cell === 'string' ? cell : (cell as Date).toISOString() };
}

/**
 * The same witness for a chart drawing its own original row date strings.
 * Date objects are outside this text count; a string interval does not match
 * them at all under the existing no-cross-type-coercion law. Unreadable cells
 * supply no instant and no count. No witness never certifies unseen cells.
 */
export function dateOrderConflictOf(cells: readonly unknown[]): DateOrderConflict | undefined {
  const strings: ReadDateString[] = [];
  for (const cell of cells) {
    if (typeof cell !== 'string') continue;
    const when = instantOf(cell);
    if (when !== undefined) strings.push(when);
  }
  return dateOrderOf(strings);
}
