/**
 * ONE CELL OF A ROW, read by the library's one reading law
 * (`vizfootprint/data` · `cellOf`), handed to the marks through this door so a
 * component reads cells from its feature and not from a library door. A cell is
 * a property of the row (a class row's getter column included); a column named
 * `constructor` that a row lacks reads as missing, never as `Object`.
 */
export { cellOf } from 'vizfootprint/data';

/** A numeric coordinate as supplied. NaN has no drawable position. */
export function num(v: unknown): number {
  return typeof v === 'number' ? v : Number.NaN;
}

/** A bucket edge from a host row — numbers and ISO strings pass through, other cells have no edge. */
export function edge(v: unknown): number | string {
  return typeof v === 'number' || typeof v === 'string' ? v : Number.NaN;
}
