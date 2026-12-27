/**
 * THE ROWS A FOLD WALKS: a count, and one reader pointed at a row at a time,
 * with the absence law already in it. A caller holding rows uses
 * {@link rowsOver}, an act holding columns uses {@link rowsOverColumns}, and
 * {@link ./groups.ts} cannot tell which.
 */
import { cellOf, nameRecord } from '../../data/rowRecord.js';
import type { TableSilence } from '../../data/silence.js';
import type { Row } from '../../data/types.js';
import type { CellReader } from '../../derive/types.js';
import { readerOver } from '../../derive/walk.js';

/**
 * How many rows there are, and a reader pointed at one of them.
 *
 * `at` may answer the SAME reader every time — a walk over a million rows must
 * not allocate a million closures — which is why the cursor is the caller's and
 * not a row object handed over.
 */
export interface Rows {
  readonly count: number;
  readonly at: (at: number) => CellReader;
}

/**
 * A list of rows as {@link Rows}, keeping the absence law.
 *
 * `silence` is the table's READING of its own silences, per column
 * (`../../data/silence.ts` · `silenceOfDecl` / `silenceOfNothing`) — the same one
 * the walker takes, so the group fold and the arithmetic cannot disagree about
 * which cells the source reported. Omitted, nothing is governed.
 *
 * ONE reader over a moving row — the shape `deriveAnalysis` builds over its
 * columns (`./analysis.ts`) — and not a `readerFor` per row: the absence law's
 * reader decides each column's gate once per READER (`../../derive/walk.ts` ·
 * `readerOver`), so a reader per row decided every gate a million times and
 * allocated a million closures doing it. `bench/derive` measured that door at
 * twice the columnar one on a bare read; this is what `Rows.at` may hand back
 * the same reader for.
 *
 * ```ts
 * valuesOf(column, rowsOver(rows, silenceOfDecl(def.data.cells.absence)));
 * ```
 */
export function rowsOver(rows: readonly Row[], silence?: TableSilence): Rows {
  let row: Row = nameRecord();
  const read = readerOver((column) => cellOf(row, column), silence);
  return {
    count: rows.length,
    at: (at) => {
      row = rows[at]!;
      return read;
    },
  };
}

/**
 * Columns folded out of a table as {@link Rows}, keeping the absence law: what
 * every act of this folder walks.
 *
 * ONE closure over a moving index, wrapped in the absence law's own reader: the
 * row door and this columnar walk are the same evaluation, and the acts cannot
 * hold two opinions about what a row is. The cursor moves and the reader does
 * not, so a million rows cost one closure.
 */
export function rowsOverColumns(columns: Readonly<Record<string, readonly unknown[]>>, count: number, silence?: TableSilence): Rows {
  let at = 0;
  // the reading law (../../data/rowRecord.ts): the columns came back through the scope as a plain object, which inherits `constructor`
  const cells: CellReader = (name) => (cellOf(columns, name) as readonly unknown[] | undefined)?.[at];
  const read = readerOver(cells, silence);
  return {
    count,
    at: (which) => {
      at = which;
      return read;
    },
  };
}
