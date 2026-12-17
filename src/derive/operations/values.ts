import type { Cell } from '../types.js';
import { epochDayOf, type DateUnit } from '../dates.js';

// ── reading a cell the fold knows the kind of ────────────────────────────────
export const num = (cells: readonly Cell[], at: number): number => cells[at] as number;

export const str = (cells: readonly Cell[], at: number): string => cells[at] as string;

export const bool = (cells: readonly Cell[], at: number): boolean => cells[at] as boolean;

/** A date argument as a day number. The `date` want already proved it parses, so there is no second opinion here. */
export const day = (cells: readonly Cell[], at: number): number => epochDayOf(str(cells, at))!;

export const unit = (cells: readonly Cell[], at: number): DateUnit => str(cells, at) as DateUnit;

/**
 * Is the first value before the second? The ONE place an order lives.
 *
 * Strings compare by code unit — no collation and no locale, so the answer is
 * the same on every machine that will ever replay this column. ISO dates
 * compare chronologically under exactly that rule, which is why a date is
 * stored as an ISO string in the first place. Both sides are one kind by the
 * time they reach here: the row walk agrees its `ordered` arguments, and the
 * `min`/`max` tallies refuse to compare across kinds.
 */
export function isBefore(left: Cell, right: Cell): boolean {
  return typeof left === 'string' ? left < (right as string) : (left as number) < (right as number);
}

/** The least of a row's ordered arguments, through the one order. */
export function leastOf(cells: readonly Cell[]): Cell {
  let best = cells[0]!;
  for (let at = 1; at < cells.length; at += 1) if (isBefore(cells[at]!, best)) best = cells[at]!;
  return best;
}

/** The greatest of a row's ordered arguments, through the one order. */
export function mostOf(cells: readonly Cell[]): Cell {
  let best = cells[0]!;
  for (let at = 1; at < cells.length; at += 1) if (isBefore(best, cells[at]!)) best = cells[at]!;
  return best;
}

/** Decimal notation, and only that — what a person reading the column would call a number. */
const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * A string that is entirely a number, or absent. `cast(to number)` is a
 * reading, never a salvage: `"12 cases"` is not 12. WHY the shape is judged
 * before `Number` reads it: `Number("0x1A")` is 26 and `Number("0b11")` is 3,
 * and `0x1A` is not 26 to anyone reading the column — base-prefixed text is
 * absent, never its value.
 */
export function numberOf(text: string): number | null {
  const trimmed = text.trim();
  if (!DECIMAL.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}
