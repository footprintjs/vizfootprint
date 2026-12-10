import { cellOf } from '../data/rowRecord.js';
import { rowIdText } from '../data/rowId.js';
import type { Row } from '../data/types.js';

/**
 * The public native spelling for a cell used as a declared row key. A key that names a row by the one reading of
 * a row id (`rowIdText`: text, a number within 2^53 - 1 of zero, a bigint) is spelled by it, so the ids a window
 * names its rows by are the ids a chart hovers and a table locates; any other key keeps its native spelling
 * (`String`), as every record minted before holds it. The two spellings agree byte for byte wherever both apply,
 * so no minted id moved when the reading changed. A number past 2^53 - 1 keeps its `String` spelling here, and no
 * chart names a row by it.
 */
export function keyedRowId(value: unknown): string {
  return rowIdText(value) ?? String(value);
}

/**
 * THE ROW IDENTITY, MINTED IN ONE PLACE — the declared key's value, or
 * `<version>#<source index>` on a table that declares none.
 *
 * WHY it is a function and not the same expression at two doors: `viewQuery`
 * names every row of a window and `findInView` names the one it found, and a
 * find that minted identities its own way would send a grid to a row id the grid
 * has never seen. The positional spelling carries the VERSION because a position
 * is only an identity inside one version of the table (`ViewQueryResult.positional`
 * is the flag that says which of the two spellings a caller is holding).
 */
export function rowIdOf(key: string | undefined, version: string | null, row: Row, index: number | undefined): string {
  return key !== undefined ? keyedRowId(cellOf(row, key)) : `${version ?? 'inline'}#${String(index)}`;
}
