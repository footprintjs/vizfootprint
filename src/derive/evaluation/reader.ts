import type { CellReader, Expr, Cell } from '../types.js';
import { type TableSilence, silenceOfNothing, readsValueTestOf } from '../../data/silence.js';
import type { Row } from '../../data/types.js';
import { cellOf } from '../../data/rowRecord.js';
import { plannedOf } from './compile.js';

// ── where a cell comes from ──────────────────────────────────────────────────

/**
 * What one governed column's gate is: the state column to ask, and the test
 * that says whether the arithmetic reads the cell.
 *
 * Built ONCE per column and remembered, because the closure below is called
 * per column per row and the test is the same one every time.
 */
interface ColumnGate {
  readonly state: string;
  readonly readsValue: (state: unknown) => boolean;
}

/**
 * A reader that keeps the absence law's second half, over any reader beneath it.
 *
 * A column whose governing state column does not say `present` reads as absent
 * — but only the columns THAT entry governs, because silence belongs to a
 * column and not to the row (`../../data/silence.ts`). A state column itself, and
 * any column no entry governs, read as they are, so that
 * `eq(report_state, "unavailable")` and `isAbsent(cases)` both stay honest on
 * the same row. A row whose state is missing, or is any of the vocabulary's
 * other words, is not `present`: `unknown` means the source could not tell the
 * two silences apart, and a tool that read it as "here it is" would be
 * inventing the answer the source refused to give.
 *
 * THE ONE DIAL, and it is per column: an entry declaring
 * `arithmetic: 'carried'` also reads the states it named in `carries`, so a
 * published bound lands in the sum. The default is `'present-only'` — exactly
 * `present`, the law every total this library has ever computed — and it is not
 * global for that reason (`../README.md` states the law). A carried state whose
 * cell holds no number still reads absent: the gate opens and {@link cellOf}
 * judges the cell it finds.
 */
export function readerOver(read: CellReader, silence: TableSilence = silenceOfNothing()): CellReader {
  // A table that declares no silence adds no work at all — the reader beneath is the reader.
  if (silence.stateColumns.length === 0) return read;
  const gates = new Map<string, ColumnGate | undefined>();
  const gateFor = (column: string): ColumnGate | undefined => {
    if (gates.has(column)) return gates.get(column);
    const governing = silence.silenceFor(column);
    const gate = governing === undefined ? undefined : { state: governing.state, readsValue: readsValueTestOf(governing) };
    gates.set(column, gate);
    return gate;
  };
  return (column) => {
    const gate = gateFor(column);
    return gate === undefined || gate.readsValue(read(gate.state)) ? read(column) : null;
  };
}

/**
 * The same law over one ROW — the door a caller holding rows wants.
 *
 * WHY it is spelled through {@link readerOver} and not beside it: the columnar
 * walk (`../../calculations/derived/analysis.ts`, one closure over a moving index) and the row door must
 * keep ONE absence law, and a second copy would agree with this one until the
 * day somebody edited one of them.
 */
export function readerFor(row: Row, silence?: TableSilence): CellReader {
  return readerOver((column) => cellOf(row, column), silence);
}

/** One ROW through the tree, absence law and all — the shortest door there is, and a thin one over {@link compile} like {@link evaluate}. */
export function evaluateRow(expr: Expr, row: Row, silence?: TableSilence): Cell {
  return plannedOf(expr)(readerFor(row, silence));
}
