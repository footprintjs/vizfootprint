/**
 * THE EDGES OF A NETWORK, READ FROM ROWS: one row of an edge table is one tie
 * between two node keys. This is the one reader of an edge row, so everything
 * that walks a network agrees on what an edge is and on when two keys are the
 * same node. The two rules, with an example each, are in `./README.md`.
 */
import { cellOf, type Row } from '../data/index.js';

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
