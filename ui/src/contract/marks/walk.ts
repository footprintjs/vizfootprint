/**
 * ONE WALK OVER THE ROWS, shared by every kind: which rows the reaching
 * selection keeps, each row's id, and the count of the rows that draw nothing.
 *
 * A cell is read by the library's reading law (`vizfootprint/data` ·
 * `cellReader`, decided once per column), so a column named `constructor` or
 * `__proto__` is a column like any other, and a row that lacks it has no value
 * there rather than an inherited one.
 */
import { cellReader, momentOf } from 'vizfootprint/data';
import { keepPredicate } from '../selection.js';
import { rowIdOf } from '../../charts/hover/rowIds.js';
import { dateValue } from '../../charts/locate/dateValue.js';
import type { RenderRow } from '../types.js';
import type { MarksInput, UndrawnReason, UndrawnRows } from './types.js';

/** A cell's reader for one column. */
export type Read = (row: RenderRow) => unknown;

/** The reader of one column, by the reading law. */
export const readerOf = (field: string): Read => cellReader(field);

/** No value: `null`, `undefined`, or a cell the row does not have (which reads `undefined`). */
export const isNoValue = (cell: unknown): boolean => cell === null || cell === undefined;

/** A finite number, the only cell a numeric position takes (no coercion: `'5'` is not 5, the `matchesClause` rule). */
export const isFiniteNumber = (cell: unknown): cell is number => typeof cell === 'number' && Number.isFinite(cell);

/**
 * A date, the only text a date position takes: text that names a moment by the library's one reader
 * of a date cell, the rule a range compares by (`dateValue`, the locate port's own rule: `momentOf`).
 * `'5'`, `'2026-02-30'`, `'Jan 5 2020'` and `'hello 5'` are not dates.
 */
export const isDateCell = (cell: unknown): cell is string => typeof cell === 'string' && dateValue(cell) !== null;

/**
 * A cell as the text a date position places, the shared rule the histogram and the line doors share: a
 * `Date` that names a moment is its ISO instant (`toISOString`), a date string that names one
 * (`isDateCell`) is itself, and anything else, an invalid `Date` or one outside the years 0001 to 9999
 * included, is `null`.
 */
export function dateTextOf(cell: unknown): string | null {
  if (cell instanceof Date) return momentOf(cell) === null ? null : cell.toISOString();
  return isDateCell(cell) ? cell : null;
}

/** The running count of one door's rows. */
export interface Tally {
  /** Count one row under a reason it draws nothing for. */
  readonly skip: (reason: UndrawnReason) => void;
  /** Count one row as drawn. */
  readonly draw: () => void;
  readonly drawn: () => number;
  readonly undrawn: () => UndrawnRows;
}

export function tally(): Tally {
  const counts = { filtered: 0, noValue: 0, notANumber: 0, outside: 0 };
  let drawn = 0;
  return {
    skip: (reason) => void (counts[reason] += 1),
    draw: () => void (drawn += 1),
    drawn: () => drawn,
    undrawn: () => ({ ...counts }),
  };
}

/** What a door reads off its input before it walks: the rows a selection keeps, and a row's id. */
export interface Walk {
  readonly keep: (row: RenderRow) => boolean;
  /** The row's hover key: its id cell when that is a string, else `undefined` (a row with no id). */
  readonly idOf: (row: RenderRow) => string | undefined;
}

export function walkOf(input: MarksInput): Walk {
  const keep = input.selection === undefined ? () => true : keepPredicate(input.selection);
  const id = readerOf(input.idField ?? 'id');
  return { keep, idOf: (row) => rowIdOf(id(row)) };
}
