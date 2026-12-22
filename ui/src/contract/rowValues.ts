/**
 * ONE CELL OF A ROW, read by the library's one reading law
 * (`vizfootprint/data` · `cellOf`), handed to the marks through this door so a
 * component reads cells from its feature and not from a library door. A cell is
 * a property of the row (a class row's getter column included); a column named
 * `constructor` that a row lacks reads as missing, never as `Object`.
 */
export { cellOf } from 'vizfootprint/data';

/**
 * THE KEY BESIDE ITS TEXT, for a mark named by text (a node, a region): a number, `true`/`false` or a `Date` rides
 * as `cell`, so a press sends the key and not its spelling. Text needs none, it is its own name. Any other cell has
 * no plain value a point can hold, so the mark keeps its text alone.
 */
export function keyCell(v: unknown): { readonly cell?: number | boolean | Date } {
  return typeof v === 'boolean' || (v instanceof Date && !Number.isNaN(v.getTime())) || (typeof v === 'number' && Number.isFinite(v)) ? { cell: v } : {};
}

/**
 * A key's text as the kind of key the others are: `"8"` beside `7` is `8`. Undefined when the others are of several
 * kinds, when there are none, or when the text is no key of that kind.
 */
export function keyLike(text: string, others: readonly unknown[]): string | number | boolean | undefined {
  const kinds = new Set(others.filter((other) => other !== null && other !== undefined).map((other) => typeof other));
  if (kinds.size !== 1) return undefined;
  return [text, Number(text), text === 'true'].find((key) => kinds.has(typeof key) && String(key) === text);
}

/** A numeric coordinate as supplied. NaN has no drawable position. */
export function num(v: unknown): number {
  return typeof v === 'number' ? v : Number.NaN;
}

/** A bucket edge from a host row — numbers and ISO strings pass through, other cells have no edge. */
export function edge(v: unknown): number | string {
  return typeof v === 'number' || typeof v === 'string' ? v : Number.NaN;
}
