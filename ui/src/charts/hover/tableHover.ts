/**
 * A HOVER THAT NAMES ITS TABLE. A row id names a row only within its table: two
 * tables keyed `1..N` share every id and none of the rows, so a hover of bare
 * ids shared across a dashboard would light loan 2 for book 2. The dashboard's
 * hover therefore carries the table its ids are on, and every view reads only
 * the ids on ITS table (`hoverOn`).
 *
 * `related` is the same rows on other tables, carried there by a relation the
 * session holds (`InteractionSession · savedRows`, a saved selection's
 * `related`). Only the session can say that: a chart's own hover names its own
 * table alone, so it lights nothing on another table — never a guess by id.
 */
import { hoverPort, type HoverPort } from './markHover.js';

/** Row ids on one table, and the same rows on the tables a held relation carries them to. */
export interface TableHover {
  readonly table: string;
  readonly ids: readonly string[];
  readonly related?: readonly { readonly table: string; readonly ids: readonly string[] }[];
}

/** The dashboard's hover: rows on a named table, or `null` when nothing is hovered. */
export type HoverState = TableHover | null;

/** The ids the hover lights on `table`: its own when it names that table, the carried ones when a relation reaches it, else `null`. */
export function hoverOn(hover: HoverState, table: string | undefined): readonly string[] | null {
  if (hover === null || table === undefined) return null;
  if (hover.table === table) return hover.ids;
  return hover.related?.find((r) => r.table === table)?.ids ?? null;
}

/** One view's port on the dashboard's hover: it reads the ids on its table, and says its marks' ids as rows of that table. */
export function hoverPortOn(hover: HoverState, table: string, set?: (next: HoverState) => void): HoverPort {
  return hoverPort(hoverOn(hover, table), set === undefined ? undefined : (ids) => set(ids === null ? null : { table, ids }));
}
