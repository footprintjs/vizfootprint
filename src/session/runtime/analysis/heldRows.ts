import { engineHere } from '../../../analysis/engine/index.js';
import { copyRow, type Row } from '../../../data/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { isPlainContainer } from '../../../detach/index.js';
import type { DeclareAnalysisOptions } from '../../types.js';

type Rows = DeclareAnalysisOptions['input'];

/**
 * THE ROWS A CALL BRINGS, while its act waits for the engine (`../../../analysis/engine/README.md`). The app goes on
 * meanwhile and may change them, and the answer would be about other rows than the ones it asked about. So the act asks
 * for them here before it waits. Once the engine is here no act waits, and the rows are passed on as they are.
 *
 * - A calculation of the library's own has a `record`. It reads cells and nothing else, so it waits with a copy.
 * - Code gets the app's own list and rows. It may know a row as an object (a `Set` of picked rows, a `WeakMap` of
 *   weights, `indexOf`) or write on it, and over a copy it would answer with another number and no error.
 */
export function heldRows(rows: Rows, { record }: Pick<RegisteredAnalysis, 'record'>): Rows {
  const own = record === undefined || engineHere() || !Array.isArray(rows) || Object.getPrototypeOf(rows) !== Array.prototype;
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
