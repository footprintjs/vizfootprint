import { rowIdOf } from '../hover/index.js';

/** Describe the first columns in display order, keeping the total beside them. */
export const CONTEXT_COLUMNS = 12;

/** A cell's display text — nullish reads as an honest em-dash, never a blank that could be misread as an empty string. */
export function formatCell(value: unknown): string {
  return value === null || value === undefined ? '—' : String(value);
}

/**
 * THE NAME A ROW IS DRAWN UNDER — its roving stop, its React key and its accessible label. A row the one reading
 * of a row id names (`rowIdOf`: text, a number no further than 2^53 - 1 from zero, a bigint) is named by that
 * text, the name its hover and its locate use, so `1`, `1n` and `'1'` are one row here too. A row with no name
 * (`true`, `null`, `NaN`, a number past 2^53 - 1) still needs a stop so the keyboard reaches it and a press
 * selects it: it keeps its `String` spelling for these alone, and is never hovered or located by it.
 */
export function rowNameOf(cell: unknown): string {
  return rowIdOf(cell) ?? String(cell);
}
