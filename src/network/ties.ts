/**
 * THE EDGES OF A NETWORK, READ FROM ROWS: one row of an edge table is one tie
 * between two node keys. This is the one reader of an edge row, so everything
 * that walks a network agrees on what an edge is and on when two keys are the
 * same node. The three rules, with an example each, are in `./README.md`.
 */
import { cellOf, dateTimeOf, type Row } from '../data/index.js';

/** One edge: the two node keys it joins, in the order its columns were named. */
export type Tie = readonly [unknown, unknown];

/**
 * The ties `rows` hold in the two columns `fields` names, in row order.
 *
 * An end with no value names no node, so its row is no tie: joining it to
 * `null` would join it to every other row that misses an end. `null` and
 * `undefined` are the only two read that way. `0`, `''` and `false` are keys a
 * column really holds.
 *
 * ```ts
 * tiesOf([{ from: 'flour', to: 'bread' }, { from: 'salt' }], ['from', 'to']); // → [['flour', 'bread']]
 * ```
 */
export function tiesOf(rows: readonly Row[], fields: readonly [string, string]): Tie[] {
  const ties: Tie[] = [];
  for (const row of rows) {
    const a = cellOf(row, fields[0]);
    const b = cellOf(row, fields[1]);
    if (a === null || a === undefined || b === null || b === undefined) continue;
    ties.push([a, b]);
  }
  return ties;
}

/**
 * Are these two keys the same node? Same type and same value: `1` and `"1"`
 * are two nodes. It is SameValueZero, the rule a `Map` key and a `Set` member
 * already follow, so `NaN` is itself and `0` is `-0`.
 */
export function sameKey(a: unknown, b: unknown): boolean {
  return a === b || Object.is(a, b); // `===` settles 0 and -0 (one node), `Object.is` settles NaN
}

/**
 * A DATE IS ONE NODE, however many `Date` objects hold it, and ISO text names it too (`dateTimeOf`, the rule a
 * selection finds its rows by). {@link sameKey} compares objects by identity, so each date is handed on as the first
 * object the rows hold for it. `nodeOf` brings an asked key to that object. An invalid `Date` is no node, as a
 * missing end is none. A text end stays text. Rows without a `Date` end are handed on as they are; otherwise a row
 * comes back with its two ends and no other column.
 *
 * ```ts
 * const day = () => new Date('2026-03-01');
 * const { rows, nodeOf } = oneNodePerDate([{ from: day(), to: 'a' }, { from: day(), to: 'b' }], ['from', 'to']);
 * rows[0].from === rows[1].from; // → true
 * nodeOf('2026-03-01') === rows[0].from; // → true
 * ```
 */
export function oneNodePerDate(rows: readonly Row[], fields: readonly [string, string]): { readonly rows: readonly Row[]; readonly nodeOf: (value: unknown) => unknown } {
  const dates = new Map<number | null, Date>();
  let dated = false;
  for (const row of rows) {
    for (const field of fields) {
      const cell = cellOf(row, field);
      if (!(cell instanceof Date)) continue;
      dated = true;
      const at = dateTimeOf(cell);
      if (at !== null && !dates.has(at)) dates.set(at, cell);
    }
  }
  if (!dated) return { rows, nodeOf: (value) => value };
  const endOf = (cell: unknown): unknown => (cell instanceof Date ? dates.get(dateTimeOf(cell)) : cell);
  return {
    rows: rows.map((row) => ({ [fields[0]]: endOf(cellOf(row, fields[0])), [fields[1]]: endOf(cellOf(row, fields[1])) })),
    nodeOf: (value) => dates.get(dateTimeOf(value)) ?? value,
  };
}
