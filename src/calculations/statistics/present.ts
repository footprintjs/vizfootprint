/**
 * WHAT AN EMPTY CELL COMES TO: nothing, and never a zero. A line or a correlation is made of the rows that hold a number in
 * both columns, a bin of the rows that hold one, and the rows that could not answer are counted. It is the rule of the
 * groups (`../derived/groups.ts`): a reducer skips what it cannot read.
 */
import { foldOnce, numbers } from '../../data/fold.js';
import type { Row } from '../../data/types.js';
import { quantileBins } from '../../analysis/stats.js';

export interface NumberPairs {
  readonly xs: readonly number[];
  readonly ys: readonly number[];
  /** The rows without a number in one of the two columns, or in both. */
  readonly leftOut: number;
}

/** The numbers of two columns, from the rows that hold both: one walk over the rows. */
export function numberPairs(rows: readonly Row[], x: string, y: string): NumberPairs {
  const { a, b } = foldOnce(rows, { a: numbers(x), b: numbers(y) });
  const xs: number[] = [], ys: number[] = [];
  a.values.forEach((value, at) => {
    const other = b.values[at]!;
    if (Number.isFinite(value) && Number.isFinite(other)) { xs.push(value); ys.push(other); }
  });
  return { xs, ys, leftOut: a.values.length - xs.length };
}

/** The bin of each value among those that are numbers, in the order given; one that is no number is in none. */
export function binsOf(values: readonly number[], k: number): (number | null)[] {
  const bins = quantileBins(values.filter(Number.isFinite), k).values();
  return values.map((value) => (Number.isFinite(value) ? bins.next().value! : null));
}
