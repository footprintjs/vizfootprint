/**
 * A ROW ID, READ ONCE INTO ITS TEXT. Every place that names a row by id (a
 * chart's hover, a table's row, the rows under a person's pointer, the id the
 * session mints for a keyed row) reads the id cell through this one rule, so a
 * host whose rows are named by numbers and a host whose rows are named by text
 * link the same rows:
 *
 * - text is its own id, exactly as written (`'01'` stays `'01'`, `' a'` keeps its space);
 * - a finite number is its shortest round-trip decimal, the spelling JavaScript
 *   gives it (`1` → `'1'`, `0.1` → `'0.1'`, `1e21` → `'1e+21'`, `-0` → `'0'`);
 * - anything else (`NaN`, an infinity, a boolean, `null`, an object, a bigint)
 *   names no row: `undefined`.
 *
 * So `1` and `'1'` name the same row, and `'01'` and `1` do not: text is text,
 * and a number is never read out of it.
 */
export function rowIdText(cell: unknown): string | undefined {
  if (typeof cell === 'string') return cell;
  return typeof cell === 'number' && Number.isFinite(cell) ? String(cell) : undefined;
}
