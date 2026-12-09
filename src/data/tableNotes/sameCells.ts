/**
 * SAME CELLS — columns whose cells are identical in every row. Found in two
 * steps, so the walk stays one pass and its memory stays bounded:
 *
 *  1. the walk gives each column a SIGNATURE (`./column.ts`): columns with
 *     identical cells always share one, so only columns sharing one are
 *     candidates;
 *  2. each candidate group is compared cell by cell, by the one cell key
 *     (`cellKey`: `0` and `"0"` differ), stopping at a column's first
 *     differing row.
 *
 * A column no row holds a value in is left out: that is its own note.
 */
import type { Row } from '../types.js';
import { cellKey, type ColumnTally } from './column.js';

/** The groups of two or more columns with identical cells, each in the table's order, ordered by their first column. */
export function sameCellGroups(rows: readonly Row[], tallies: readonly ColumnTally[]): readonly (readonly string[])[] {
  const bySignature = new Map<string, string[]>();
  for (const tally of tallies) {
    if (tally.nonMissing === 0) continue;
    const group = bySignature.get(tally.signature);
    if (group === undefined) bySignature.set(tally.signature, [tally.name]);
    else group.push(tally.name);
  }
  const groups: string[][] = [];
  for (const candidates of bySignature.values()) {
    if (candidates.length < 2) continue;
    const classes: string[][] = [];
    for (const name of candidates) {
      const home = classes.find((members) => sameCells(rows, members[0]!, name));
      if (home === undefined) classes.push([name]);
      else home.push(name);
    }
    groups.push(...classes.filter((members) => members.length >= 2));
  }
  const order = new Map(tallies.map((tally, i) => [tally.name, i]));
  return groups.sort((a, b) => order.get(a[0]!)! - order.get(b[0]!)!);
}

/** True when two columns hold the same cell in every row. */
function sameCells(rows: readonly Row[], a: string, b: string): boolean {
  for (const row of rows) if (cellKey(row[a]) !== cellKey(row[b])) return false;
  return true;
}
