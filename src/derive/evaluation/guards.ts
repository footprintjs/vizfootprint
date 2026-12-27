import type { OpExpr, Cell } from '../types.js';
import { ABSENCE_PRESENT } from '../../def/types.js';
import { isoOfMoment, epochDayOf } from '../dates.js';
import type { ArgWant } from '../ops.js';

/**
 * What one reducer node came to for THIS row's group — the answer
 * {@link ../../calculations/derived/groups.ts} broadcasts back.
 *
 * Keyed by the NODE itself and not by a position, because `case` and
 * `coalesce` do not evaluate the arms they did not pick: a counter that
 * advanced as the walk went would number the same node differently on two rows.
 */
export type GroupAnswer = (node: OpExpr) => Cell;

/**
 * The DEFAULT word for "the thing reported; here it is".
 *
 * The vocabulary belongs to the def (`AbsenceDecl.states`, whose canonical list
 * is `ABSENCE_STATES`), and since the anchors became the definition's so does
 * the word itself (`AbsenceDecl.present`). The walker never compares to this
 * constant: it reads the definition's word through the port
 * (`readsValueTestOf` over `ColumnSilence.present`, `../../data/silence.ts`).
 * This export is the default that port fills in when a definition named none
 * — kept as a public name, and a test pins it to the def's. The arithmetic
 * REQUIRES a vocabulary to be able to say its word: a table whose states
 * cannot would read as absent in every cell of every row, so the def door
 * (`../../def/validate.ts`) refuses such a vocabulary before it reaches here.
 */
export const PRESENT = ABSENCE_PRESENT;

// ── what a value is, once it is in the arithmetic ────────────────────────────

/**
 * A value as a cell, or the silence it really is: a non-finite number, an
 * invalid `Date`, any other object, `undefined` and `null` are all absent. A
 * valid `Date` becomes the ISO day this grammar means by a date — the engine
 * calls a column `date` only when it holds `Date` objects, and a column the
 * judge accepts must be one the walk can read ({@link isoOfMoment} says why).
 * The whole of the arithmetic-edge law, in one function.
 */
export function asCell(value: unknown): Cell {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (value instanceof Date) return isoOfMoment(value);
  return null;
}

/** One want's test, over a present cell — what {@link holderOf} answers, and what a fold binds before its row loop. */
export type Holds = (cell: Cell) => boolean;

const isNumber: Holds = (cell) => typeof cell === 'number';

const isText: Holds = (cell) => typeof cell === 'string';

const isBoolean: Holds = (cell) => typeof cell === 'boolean';

const isDay: Holds = (cell) => typeof cell === 'string' && epochDayOf(cell) !== null;

/** `ordered` accepts anything with an order; `any` and `same` accept any present value. */
const hasOrder: Holds = (cell) => typeof cell !== 'boolean';

const anything: Holds = () => true;

/**
 * THE ONE TABLE of what each want accepts — read through {@link holderOf} by a
 * compiled strict position and by a reducer's per-row skip alike, so the two
 * cannot hold two opinions about one kind.
 */
const HOLDS: Readonly<Record<ArgWant, Holds>> = Object.freeze({
  number: isNumber,
  string: isText,
  unit: isText,
  target: isText,
  boolean: isBoolean,
  date: isDay,
  ordered: hasOrder,
  any: anything,
  same: anything,
});

/**
 * Is a present value the kind the position wanted? — the test, chosen ONCE for
 * a position, so the per-row work is the test itself and never the choosing
 * of it. {@link compile} binds one into every strict position; a reducer's
 * fold (`../../calculations/derived/groups.ts`) binds one before its row loop.
 *
 * Read from the same `wants` the judge read, so the check a person was refused
 * by is the check their data is held to. `date` is where "non-ISO date text is
 * absent" is enforced: `2026/01/04` in a date position makes the row absent
 * rather than a date some engines would read and others would not. A group
 * fold that judged its rows by a second rule would let a `sum` add something a
 * row walk would have called absent — which is why there is one table and one
 * door to it.
 */
export function holderOf(want: ArgWant): Holds {
  return HOLDS[want];
}
