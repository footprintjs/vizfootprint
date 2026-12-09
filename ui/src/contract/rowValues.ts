/**
 * ONE CELL OF A ROW, read as the row's OWN property — the library's one rule
 * (`vizfootprint/data` · `cellOf`), handed to the marks through this door so a
 * component reads cells from its feature and not from a library door. A column
 * named `constructor` that a row lacks reads as missing, never as `Object`.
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
