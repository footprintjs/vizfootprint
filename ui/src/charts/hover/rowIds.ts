/**
 * WHICH ROWS A MARK STANDS FOR, read off what the host sent. A row id is the
 * host's own word for one row (the session's `rowIds`, a table's key column):
 * a string, or a finite number said in its digits. Anything else names no row,
 * so it is left out rather than spelled into an id that no host holds.
 */

/** The row id one cell carries, or `undefined` when the cell names no row. */
export function rowIdOf(cell: unknown): string | undefined {
  if (typeof cell === 'string') return cell;
  if (typeof cell === 'number' && Number.isFinite(cell)) return String(cell);
  return undefined;
}

/**
 * The row ids an AGGREGATE row lists — one row per bar or bin, the rows it
 * counts listed on one field — distinct, in the order sent. A cell that is
 * not a list names no rows.
 */
export function rowIdsOf(cell: unknown): readonly string[] {
  return Array.isArray(cell) ? distinctIds(cell.map(rowIdOf)) : [];
}

/** Each id once, in first-seen order; a missing id is skipped. */
export function distinctIds(ids: Iterable<string | undefined>): string[] {
  const seen = new Set<string>();
  for (const id of ids) if (id !== undefined) seen.add(id);
  return [...seen];
}
