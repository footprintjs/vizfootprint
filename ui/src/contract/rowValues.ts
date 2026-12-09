/**
 * ONE CELL OF A ROW, read by the library's one reading law
 * (`vizfootprint/data` · `cellOf`), handed to the marks through this door so a
 * component reads cells from its feature and not from a library door. A cell is
 * a property of the row (a class row's getter column included); a column named
 * `constructor` that a row lacks reads as missing, never as `Object`.
 */
export { cellOf } from 'vizfootprint/data';

/** A row value as a number, or 0 — mirrors the apps' own coercion for unencodable cells. */
export function num(v: unknown): number {
  return typeof v === 'number' ? v : 0;
}

/** A bucket edge from a host row — numbers and ISO strings pass through, anything else is 0. */
export function edge(v: unknown): number | string {
  return typeof v === 'number' || typeof v === 'string' ? v : 0;
}
