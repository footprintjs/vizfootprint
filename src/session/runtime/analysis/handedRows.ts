import { copyRow, type Row } from '../../../data/index.js';
import { sameCell } from '../../rowPlacement.js';
import { isPlainRow } from './heldRows.js';

/**
 * Copies of the rows that an app handed in, or `undefined` where there is more to them than plain cells: a cell that is
 * computed or hidden, one that the row's class gives it, a symbol, a field on the list itself. The rows of a table have
 * none of that, and an app's code may go by it. No cell is computed to find out.
 *
 * They are copies because code may write on the rows it gets. So these are taken before it runs.
 */
export function plainCopies(rows: readonly Row[]): readonly Row[] | undefined {
  try {
    const plainList = Array.isArray(rows) && Object.getPrototypeOf(rows) === Array.prototype && Reflect.ownKeys(rows).length === rows.length + 1;
    return plainList && rows.every((row) => isPlainRow(row) && Object.getOwnPropertySymbols(row).length === 0) ? rows.map(copyRow) : undefined;
  } catch {
    return undefined; // a row that cannot even be looked at
  }
}

/** A table's own rows as an app handed them in: with all of its columns, or with some of them only. */
export interface OwnRowsHanded {
  /** The columns they have, in the order that every one of them keeps. */
  readonly columns: readonly string[];
  /** The columns that the table has besides. */
  readonly leftOut: readonly string[];
  /** Nothing is left out, and each row has its cells in the table's order: they are the table's rows as they are. */
  readonly whole: boolean;
}

/**
 * Are these a table's own rows, in its order and cell for cell, apart from columns that none of them has? `undefined` when
 * they are other rows, or when nobody can say: a cell that cannot be compared must not end the act.
 *
 * An app that keeps its own list of rows hands in such ones: its list never has the columns that the steps of a session
 * land on the table. So does an app that hands on what it asked a view for, column by column.
 */
export function ownRowsHanded(handed: readonly Row[], table: readonly Row[]): OwnRowsHanded | undefined {
  try {
    const columns = handed.length === table.length ? inOneOrder(handed) : undefined;
    return columns === undefined ? undefined : cellForCell(handed, table, columns);
  } catch {
    return undefined;
  }
}

/**
 * The columns of these rows, in an order that every row keeps: a row may lack a cell, and has the others in this order.
 * `undefined` where the rows have none, because one list of columns could not give each of them back as it was.
 */
function inOneOrder(rows: readonly Row[]): readonly string[] | undefined {
  const columns: string[] = [];
  for (const row of rows) {
    let at = 0;
    for (const name of Object.keys(row)) {
      if (columns[at] !== name) {
        const known = columns.indexOf(name);
        if (known === -1) columns.splice(at, 0, name);
        else if (known < at) return undefined;
        else at = known;
      }
      at += 1;
    }
  }
  return columns;
}

function cellForCell(handed: readonly Row[], table: readonly Row[], columns: readonly string[]): OwnRowsHanded | undefined {
  const had = new Set(columns);
  const leftOut = new Set<string>();
  let inOrder = true;
  for (const [at, row] of handed.entries()) {
    const [names, own] = [Object.keys(row), table[at]!];
    let held = 0;
    for (const name of Object.keys(own)) {
      if (!had.has(name)) {
        leftOut.add(name);
        continue;
      }
      // the table's row has a cell here that this row has not, or has another one
      if (!Object.hasOwn(row, name) || !sameCell(row[name], own[name])) return undefined;
      if (names[held] !== name) inOrder = false;
      held += 1;
    }
    if (held !== names.length) return undefined; // the row has a cell that the table's has not
  }
  return { columns, leftOut: [...leftOut], whole: inOrder && leftOut.size === 0 };
}

/** The rows of a table as an app handed them in for an act: with these columns only, in this order (`AnalysisAct.rows`). */
export function withColumns(rows: readonly Row[], columns: readonly string[]): readonly Row[] {
  return rows.map((row) => Object.fromEntries(columns.filter((name) => Object.hasOwn(row, name)).map((name) => [name, row[name]])));
}
