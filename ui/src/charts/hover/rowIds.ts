/**
 * WHICH ROW A CELL NAMES, read off what the host sent, by the library's one
 * reading of a row id (`vizfootprint/data` · `rowIdText`): text is its own id,
 * a number no further than 2^53 - 1 from zero is its shortest round-trip
 * decimal (`1` → `'1'`, `-7` → `'-7'`), a bigint its decimal (`1n` → `'1'`),
 * and any other cell names no row (a number past 2^53 - 1 among them: it may be
 * two 64-bit ids made one). So a host whose rows are named by numbers (a key
 * column holding `1, 2, 3`) and a host or a session naming them `'1', '2',
 * '3'` hover the same rows, and `'01'` is never the row `1`: text is text.
 *
 * This is the hover's row identity, not a selection's value: a `match` clause
 * still keeps rows by the cell as the row holds it (`membershipOf`, where `"1"`
 * is a member of no list holding `1`), because a selection is a condition on a
 * column's values and lands in the record.
 */
import { rowIdText } from 'vizfootprint/data';

/** The hover key one cell carries, or `undefined` when the cell names no row (`rowIdText`). */
export function rowIdOf(cell: unknown): string | undefined {
  return rowIdText(cell);
}

/**
 * The rows an AGGREGATE row lists — one bar or bin, the rows it counts listed on
 * one field — ONE ENTRY PER ROW, in the order sent: a repeated id is two rows,
 * and an entry that names no row is still a row (`undefined`), one that can
 * never be hovered. A cell that is not a list lists no rows.
 */
export function rowIdsOf(cell: unknown): readonly (string | undefined)[] {
  return Array.isArray(cell) ? cell.map(rowIdOf) : [];
}

/** Each id once, in first-seen order; a row with no id is skipped. What a mark SAYS on the `hover` verb. */
export function distinctIds(ids: Iterable<string | undefined>): string[] {
  const seen = new Set<string>();
  for (const id of ids) if (id !== undefined) seen.add(id);
  return [...seen];
}
