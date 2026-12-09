/**
 * SAME CELLS — columns whose cells are identical in every row. The work is
 * bounded, and when it stops it says so:
 *
 *  1. the walk gives each column a SIGNATURE (`./column.ts`): columns with
 *     identical cells always share one, so only columns sharing one are
 *     candidates, and a column whose signature no other column shares is
 *     known to have no twin without another look;
 *  2. inside a signature group, every other column is compared with the
 *     group's FIRST column, cell by cell (`sameCell`: `0` and `"0"` differ),
 *     stopping at the first row that differs. The columns equal to it are one
 *     group; the rest start a group of their own, headed by the first of them,
 *     and are compared again the same way;
 *  3. every cell compared spends one unit of a BUDGET. When it runs out the
 *     comparing stops: a column whose comparison did not finish, and every
 *     candidate after it, is reported as not looked for — and no column is
 *     called identical to another unless every one of its cells was compared.
 *
 * A column no row holds a value in is left out: that is its own note.
 */
import { cellReader } from '../rowRecord.js';
import type { Row } from '../types.js';
import { sameCell, type ColumnTally } from './column.js';

/** What the comparing found, and what it did not reach. */
export interface SameCells {
  /** Groups of two or more columns with identical cells, each in the table's order, ordered by their first column. */
  readonly groups: readonly (readonly string[])[];
  /** The candidate columns whose comparison the budget did not let finish, in the table's order. */
  readonly notLookedFor: readonly string[];
}

/** Find the identical columns, spending at most `budget` cell comparisons. */
export function sameCellGroups(rows: readonly Row[], tallies: readonly ColumnTally[], budget: number): SameCells {
  const order = new Map(tallies.map((tally, i) => [tally.name, i]));
  const bySignature = new Map<string, string[]>();
  for (const tally of tallies) {
    if (tally.nonMissing === 0) continue;
    const group = bySignature.get(tally.signature);
    if (group === undefined) bySignature.set(tally.signature, [tally.name]);
    else group.push(tally.name);
  }
  let left = budget;
  const groups: string[][] = [];
  const notLookedFor: string[] = [];
  for (const candidates of bySignature.values()) {
    let pool = candidates;
    while (pool.length >= 2) {
      if (left <= 0) {
        notLookedFor.push(...pool.slice(1));
        break;
      }
      const head = pool[0]!;
      const headCells = rows.map(cellReader(head)); // read once: each comparison then reads one cell a row
      const same = [head];
      const rest: string[] = [];
      for (const name of pool.slice(1)) {
        if (left <= 0) {
          notLookedFor.push(name);
          continue;
        }
        const compared = compare(rows, headCells, name, left);
        left -= compared.spent;
        if (compared.same === undefined) notLookedFor.push(name);
        else (compared.same ? same : rest).push(name);
      }
      if (same.length >= 2) groups.push(same);
      // the head is settled either way; the ones that differed from it are compared among themselves
      pool = rest;
    }
  }
  return {
    groups: groups.sort((a, b) => order.get(a[0]!)! - order.get(b[0]!)!),
    notLookedFor: notLookedFor.sort((a, b) => order.get(a)! - order.get(b)!),
  };
}

/** Compare a column with the group's first, cell by cell, spending at most `budget` comparisons: same, different, or undefined when the budget ended first. */
function compare(rows: readonly Row[], headCells: readonly unknown[], name: string, budget: number): { readonly same: boolean | undefined; readonly spent: number } {
  const reach = Math.min(rows.length, budget);
  const read = cellReader(name);
  for (let i = 0; i < reach; i++) {
    const a = headCells[i];
    const b = read(rows[i]!);
    // the common case first: the same primitive (NaN never equals itself, and falls to the full rule)
    if (a === b && typeof a !== 'object') continue;
    if (!sameCell(a, b)) return { same: false, spent: i + 1 };
  }
  return { same: reach === rows.length ? true : undefined, spent: reach };
}
