/**
 * WHO HAS A TABLE OR A COLUMN AT A PLACE, AND WHAT THE STEPS BEFORE IT LEAVE OPEN, for the check that asks whether every sentence of a
 * record is so (`./said.coverage.helpers.ts`): from the definition, the commits, and what the open session shows.
 */
import type { CommitRecord } from '../log/index.js';
import { effectiveColumnsOf } from '../session/runtime/read/columns.js';
import { columnsGoneAt, tablesGoneAt } from '../session/runtime/read/derived.js';
import { actOf, isOlderCode } from './checks.coverage.helpers.js';
import { tableKey } from './index.js';
import type { Place } from './place.coverage.helpers.js';

/** A calculation that brings columns over from a table along a relation, where the definition has no such table any more: nobody can name those columns. */
export const isUnreadable = ({ one }: Pick<Place, 'one'>, { viewId, value }: CommitRecord): boolean => {
  const { builtin, from } = (viewId.startsWith('analysis:') ? (value as { readonly def?: { readonly builtin: string; readonly from?: string } }).def : undefined) ?? { builtin: 'none' };
  return builtin === 'bringOver' && !(from! in one.def.data);
};

/** Does this step leave open which columns it made on that table, or, without one, which tables it made? */
const leavesOpen = (place: Place, table?: string) => (commit: CommitRecord): boolean => isUnreadable(place, commit) || (table !== undefined && isOlderCode(commit) && (actOf(commit).landsOn ?? actOf(commit).table) === table);

/** Where on the path a step last touched a key. */
const lastOn = ({ before, touched }: Place, key: string): number => before.map(({ id }) => touched.get(id)!.has(key)).lastIndexOf(true);

/** Has a step left it open since the rows of that table were made? */
export const isLeftOpen = (place: Place, table?: string): boolean => place.before.slice(table === undefined ? 0 : lastOn(place, tableKey(table)) + 1).some(leavesOpen(place, table));

/** Where on the path a step made what stands under that key, as its commit says, or -1. */
export function madeAt(place: Place, key: string): number {
  const last = lastOn(place, key);
  return last >= 0 && place.after.get(place.before[last]!.id)!.has(key) ? last : -1;
}
/** …and one after it leaves open whether it did so again. */
export const mayBeAnother = (place: Place, key: string, table?: string): boolean => madeAt(place, key) >= 0 && place.before.slice(madeAt(place, key) + 1).some(leavesOpen(place, table));

/** The definition names that column, or the step that cut the table does. */
export function isNamed(place: Place, table: string, column: string): boolean {
  const { rows = [], columns = {} } = place.one.def.data[table] ?? {};
  const { groupBy = [], measures = [] } = (place.before[madeAt(place, tableKey(table))]?.value as { readonly def?: { readonly groupBy?: readonly string[]; readonly measures?: readonly { readonly as: string }[] } } | undefined)?.def ?? {};
  return column in (rows[0] ?? columns) || [...groupBy, ...measures.map(({ as }) => as)].includes(column);
}

/** Neither the definition nor a step has that table, as far as their commits say. */
export const isNoTable = ({ one, at }: Place, table: string): boolean => !(table in one.def.data) && !at.tablesAt().includes(table) && !tablesGoneAt(at).has(table);

/** Nobody has a column of that name there. One that the session lost was made by a step all the same, and of a table that is not here something else is said. */
export async function hasNone(place: Place, table: string, column: string): Promise<boolean> {
  const here = await effectiveColumnsOf(place.at, table);
  return !columnsGoneAt(place.at, table).has(column) && !('rejected' in here) && !here.some(({ name }) => name === column) && !isLeftOpen(place, table);
}
