/**
 * A TABLE: the rows the selection keeps, in their order, each its own mark.
 *
 * A table has no channel to place a value on, so a kept row is always drawn:
 * the only rows it does not show are the ones a filter keeps out. (A
 * highlight that reaches it dims a row rather than dropping it: that is the
 * table's own look, `VizTable`, over the rows it is handed.)
 */
import type { RenderRow } from '../types.js';
import type { MarksInput, PreparedMarks } from './types.js';
import { tally, walkOf } from './walk.js';

/** One row of the table, and the row it stands for. */
export interface TableMark {
  readonly row: RenderRow;
  /** The one row this mark is, by its id (`[undefined]` when its id cell is not a string). */
  readonly rowIds: readonly (string | undefined)[];
}

/** The table's prepared marks: the kept rows. A host hands `marks.map((m) => m.row)` to `VizTable` as its `data`. */
export function tableMarks(input: MarksInput): PreparedMarks<TableMark> {
  const { keep, idOf } = walkOf(input);
  const count = tally();
  const marks: TableMark[] = [];
  for (const row of input.rows) {
    if (!keep(row)) count.skip('filtered');
    else {
      count.draw();
      marks.push({ row, rowIds: [idOf(row)] });
    }
  }
  return { marks, drawn: count.drawn(), undrawn: count.undrawn() };
}
