/**
 * THE EDGES OF A NETWORK, READ FROM ROWS: one row of an edge table is one tie
 * between two node keys. This is the one reader of an edge row, so everything
 * that walks a network agrees on what an edge is and on when two keys are the
 * same node. The three rules, with an example each, are in `./README.md`.
 */
import { isPlainDate } from '../data/plainValue.js';
import { dateTimeOf } from '../data/rangeEnd.js';
import { cellOf } from '../data/rowRecord.js';
import type { Row } from '../data/types.js';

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
 * A DATE IS ONE NODE, however many `Date` objects hold it (`dateTimeOf`, the rule a selection finds its rows by).
 * {@link sameKey} compares objects by identity, so each date is handed on as the first object the rows hold for it. An
 * invalid `Date` is no node, as a missing end is none. Every other end is handed on as it is: text stays text, and a
 * `Date` that is not a plain one is refused in words by the door that asked: the one that records a walk, or
 * `./network.ts`. Rows without a `Date` end are handed on as they are; otherwise a row comes back with the named columns and
 * no other. `./tree.ts` names a key and its levels, where a network names two ends.
 *
 * `nodeOf` brings an asked key to the end that holds it: the end with the very same text, then the `Date` end of that
 * moment, then the first text end that names the moment, because DuckDB hands its dates back as text. A key that no end
 * holds stays as it was asked. It may read every row, so ask it for the keys of a question and not for each row.
 *
 * ```ts
 * const day = () => new Date('2026-03-01');
 * const { rows, nodeOf } = oneNodePerDate([{ from: day(), to: 'a' }, { from: day(), to: 'b' }], ['from', 'to']);
 * rows[0].from === rows[1].from; // → true
 * nodeOf('2026-03-01') === rows[0].from; // → true
 * ```
 */
export function oneNodePerDate(rows: readonly Row[], fields: readonly string[]): { readonly rows: readonly Row[]; readonly nodeOf: (value: unknown) => unknown } {
  const dates = new Map<number, Date>();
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
  const endOf = (cell: unknown): unknown => {
    if (!(cell instanceof Date)) return cell;
    const at = dateTimeOf(cell);
    if (at !== null) return dates.get(at);
    return isPlainDate(cell) ? undefined : cell;
  };
  const firstEnd = (is: (cell: unknown) => boolean): unknown => {
    for (const row of rows) for (const field of fields) if (is(cellOf(row, field))) return cellOf(row, field);
    return undefined;
  };
  return {
    rows: dated ? rows.map((row) => Object.fromEntries(fields.map((field) => [field, endOf(cellOf(row, field))]))) : rows,
    nodeOf: (value) => {
      const at = dateTimeOf(value);
      if (at === null) return value;
      const textEnd = (is: (text: string) => boolean) => firstEnd((cell) => typeof cell === 'string' && is(cell));
      return textEnd((text) => text === value) ?? dates.get(at) ?? textEnd((text) => dateTimeOf(text) === at) ?? value;
    },
  };
}
