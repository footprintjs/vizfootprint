import { copyRow, type Row } from '../../../data/index.js';
import { isPlainContainer } from '../../../detach/index.js';
import type { DeclareAnalysisOptions } from '../../types.js';

type Rows = DeclareAnalysisOptions['input'];

/**
 * THE ROWS A CALL BRINGS, for an act that `waits` for its calculation to load. The app goes on meanwhile and may change
 * them, and the answer would be about other rows than the ones it asked about. So the act asks for them here before it
 * waits. For an act that does not wait, the rows are passed on as they are.
 *
 * Only a calculation of the library waits. It reads cells and nothing else, so it waits with a copy. An analysis in code
 * never does, and gets the app's own list and rows. It may know a row as an object (a `Set` of picked rows, a `WeakMap`
 * of weights, `indexOf`) or write on it, and over a copy it would answer with another number and no error.
 */
export function heldRows(rows: Rows, waits: boolean): Rows {
  const own = !waits || !Array.isArray(rows) || Object.getPrototypeOf(rows) !== Array.prototype;
  return own ? rows : rows.map(heldRow);
}

/** Is there nothing to a row but plain cells? A copy of one with a cell that is computed or hidden would compute that cell at the wrong time, or lose it. */
export function isPlainRow(row: Row): boolean {
  return isPlainContainer(row) && !Array.isArray(row) && Object.getOwnPropertyNames(row).every((name) => {
    const cell = Object.getOwnPropertyDescriptor(row, name);
    return cell !== undefined && cell.enumerable === true && 'value' in cell;
  });
}

/** A copy of a plain row. Any other is passed on as it is. */
const heldRow = (row: Row): Row => (isPlainRow(row) ? copyRow(row) : row);
