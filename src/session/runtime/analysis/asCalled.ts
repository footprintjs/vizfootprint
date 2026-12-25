import { parseCause } from '../../../cause/index.js';
import { copyRow, type Row } from '../../../data/index.js';
import { isPlainContainer } from '../../../detach/index.js';
import type { DeclareAnalysisOptions } from '../../types.js';

/**
 * WHAT THE CALL SAID, read once and held apart from the app's own objects (`../../../detach/README.md`).
 *
 * An act takes a while: it reads its rows, and the first one of a page waits for a download. The app goes on meanwhile
 * and may use its options, its cause or its rows for the next call. An act that looked at them again would run over
 * another table than the one it was asked for, or stand on the record under another actor.
 *
 * - Each option is read by its name, so one that the object inherits counts too.
 * - A cause the library cannot read is passed on as it is: the act throws where it always did, in the same words.
 * - Rows are copied where a copy holds all that they do. A list or a row of a class of the app's own is passed on as it is.
 */
export function asCalled(opts: DeclareAnalysisOptions): DeclareAnalysisOptions {
  const { agentCall, def, input, table, cause, as, correlationId } = opts;
  const read = parseCause(cause);
  return {
    agentCall, def, table, as, correlationId,
    cause: read.ok ? read.cause : cause,
    input: Array.isArray(input) ? heldRows(input) : input,
  } satisfies Record<keyof DeclareAnalysisOptions, unknown>;
}

/** The list with a copy of every row, and with what it carries besides: `csvParse` of d3 puts `columns` on its list. */
function heldRows(rows: readonly Row[]): readonly Row[] {
  if (Object.getPrototypeOf(rows) !== Array.prototype) return rows;
  const besides = Object.keys(rows).slice(rows.length); // the names of its rows come first
  return Object.assign(rows.map(heldRow), Object.fromEntries(besides.map((name) => [name, (rows as unknown as Row)[name]])));
}

/** A copy of the row. One with a cell its keys do not list (a computed one) is passed on as it is too: a copy would lose it. */
function heldRow(row: Row): Row {
  const plain = isPlainContainer(row) && !Array.isArray(row) && Object.getOwnPropertyNames(row).length === Object.keys(row).length;
  return plain ? copyRow(row) : row;
}
