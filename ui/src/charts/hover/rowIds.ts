/**
 * WHICH ROW A CELL NAMES, read off what the host sent. A hover key is a STRING
 * (`RendererCallbacks.hover`, `RenderState.hover`), and a row is compared the
 * way a selection compares a row's key: the cell as the row holds it, by
 * SameValueZero (`vizfootprint/data` · `membershipOf`, the set a `match` clause
 * keeps rows by — `"1"` is a member of no list holding `1`). So a string cell is
 * its own hover key, and a cell of any other type names no row here: spelling
 * the number `1` as `"1"` would make it the same row as a string `"1"`, which no
 * selection ever does. A host whose key column holds numbers sends the string
 * ids it hovers by on a field of their own (`idField`, `rowIdsField`) — the
 * session's `rowIds` are one such list.
 */

/** The hover key one cell carries — the cell itself when it is a string — or `undefined` when the cell names no row. */
export function rowIdOf(cell: unknown): string | undefined {
  return typeof cell === 'string' ? cell : undefined;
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
