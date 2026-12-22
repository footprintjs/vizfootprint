/**
 * WHICH RELATION A ROLLUP FOLLOWS: one, always. `by` names it by the column
 * that points, and where only one points here nothing needs to be said.
 */
import type { BringOverJoin } from '../../analysis/bringOver/columns.js';
import { noRelationProblem } from '../../analysis/bringOver/validate.js';

/** The declared relation `by` picks, or the only one there is. `undefined` when neither settles it. */
export function relationFollowed(by: string | undefined, joins: readonly BringOverJoin[]): BringOverJoin | undefined {
  return by === undefined ? (joins.length === 1 ? joins[0] : undefined) : joins.find((join) => join.column === by);
}

/** Why no relation is settled, in a sentence that lists what `by` may name. */
export function unsettledProblem(rollup: { readonly id: string; readonly table: string; readonly from: string; readonly by: string | undefined }, joins: readonly BringOverJoin[]): string {
  const { id, table, from, by } = rollup;
  if (joins.length === 0) return noRelationProblem(id, `rolls "${from}" up onto "${table}"`, from, table);
  const choices = joins.map((join) => `"${join.column}"`).join(', ');
  return by === undefined
    ? `analysis "${id}" rolls "${from}" up onto "${table}", and ${String(joins.length)} declared relations point there; say which one to follow with by, one of ${choices}`
    : `analysis "${id}" rolls "${from}" up onto "${table}" by "${by}", but no declared relation points there from that column; by may be ${joins.length === 1 ? choices : `one of ${choices}`}`;
}
