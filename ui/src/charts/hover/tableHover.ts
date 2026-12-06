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
 *
 * A carried row may stand for MORE rows than the hover holds (an aggregate's
 * group of which the selection holds some): it is listed in `partly`, and the
 * hover owner draws it `some`, never `all` (`HoverPort.partly`). An ids-only
 * consumer (`RenderState.hover`) is handed only the WHOLLY hovered ids
 * (`hoverOn`), so it can never draw such a row as wholly hovered.
 */
import { hoverPort, type HoverPort } from './markHover.js';

/** Row ids on one table, and the same rows on the tables a held relation carries them to. */
export interface TableHover {
  readonly table: string;
  /** Every row the hover touches on this table — `partly` among them. */
  readonly ids: readonly string[];
  /** The rows of `ids` hovered only in part. */
  readonly partly?: readonly string[];
  readonly related?: readonly { readonly table: string; readonly ids: readonly string[]; readonly partly?: readonly string[] }[];
}

/** The dashboard's hover: rows on a named table, or `null` when nothing is hovered. */
export type HoverState = TableHover | null;

/** What the hover touches on `table`: its own rows when it names that table, the carried ones when a relation reaches it, else nothing. */
export function rowsOn(hover: HoverState, table: string | undefined): { readonly ids: readonly string[]; readonly partly?: readonly string[] } | undefined {
  if (hover === null || table === undefined) return undefined;
  if (hover.table === table) return hover;
  return hover.related?.find((r) => r.table === table);
}

/** The ids the hover lights WHOLLY on `table`, or `null` — what an ids-only consumer (`RenderState.hover`) is handed. */
export function hoverOn(hover: HoverState, table: string | undefined): readonly string[] | null {
  const on = rowsOn(hover, table);
  if (on === undefined) return null;
  const inPart = new Set(on.partly);
  return on.ids.filter((id) => !inPart.has(id));
}

/** The ids the hover lights only IN PART on `table`, or `null`. */
export function partlyOn(hover: HoverState, table: string | undefined): readonly string[] | null {
  return rowsOn(hover, table)?.partly ?? null;
}

/**
 * What a host pushes on `RenderState` for a view on `table`: `hover`, the WHOLLY hovered ids, and (protocol 2.2) the
 * ids hovered only in part on `hoverPartly`, present only when there are any — so a 2.1 renderer, reading `hover`
 * alone, never draws a row hovered in part as wholly hovered, and a 2.2 renderer draws it `some`.
 */
export function renderHoverOn(hover: HoverState, table: string | undefined): { readonly hover: readonly string[] | null; readonly hoverPartly?: readonly string[] } {
  const partly = partlyOn(hover, table);
  return { hover: hoverOn(hover, table), ...(partly === null ? {} : { hoverPartly: partly }) };
}

/** One view's port on the dashboard's hover: it reads the ids on its table (wholly and in part), and says its marks' ids as rows of that table. */
export function hoverPortOn(hover: HoverState, table: string, set?: (next: HoverState) => void): HoverPort {
  return hoverPort(hoverOn(hover, table), set === undefined ? undefined : (ids) => set(ids === null ? null : { table, ids }), partlyOn(hover, table));
}
