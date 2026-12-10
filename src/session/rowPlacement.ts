/**
 * WHERE A VALUE COMPUTED ON ONE TABLE'S ROW MAY LAND ON ANOTHER'S — by the
 * row's identity, never by its position.
 *
 * A columns-channel analysis computes one value per row of the table it READ,
 * in that table's row order. When it lands on the table it read, the order is
 * the identity: row 3's value is row 3's. When it lands on ANOTHER table, row 3
 * of the answer is not row 3 of the target — they may be different things
 * entirely — so position says nothing, and a value written there would sit
 * beside a row it was never computed from.
 *
 * So the two tables are joined by their KEYS, read the way every other door
 * reads a row's identity (`./rowIdentity.ts` · `keyedRowId`, the spelling a
 * window's row ids and a hover use): a target row gets the value computed for
 * the row with its key, or none (missing, and counted); a computed value whose
 * key no target row holds is not written, and is counted. A table with no key,
 * or a key that names two rows on either side, cannot place anything — the act
 * is refused in a sentence before it lands, never written by position.
 */

import { cellOf } from '../data/rowRecord.js';
import type { Row } from '../data/types.js';
import { keyedRowId } from './rowIdentity.js';

/** How a run's per-row values met the rows of the table they landed on — tables, keys and counts only. */
export interface RowPlacement {
  /** The table the values were computed over: the rows the act read. */
  readonly computedOver: string;
  /** The table the values landed on. */
  readonly landsOn: string;
  /** The key column each table's rows were identified by. */
  readonly keys: { readonly computedOver: string; readonly landsOn: string };
  /** Rows of the table landed on. */
  readonly rows: number;
  /** Rows that got the value computed for their own key. */
  readonly placed: number;
  /** Rows that got no value: no computed row holds their key, or their key cell is empty. `placed + missing === rows`. */
  readonly missing: number;
  /** Computed values that were not written: their row's key is held by no row landed on, or their key cell is empty. */
  readonly unplaced: number;
}

/** One side of the join: a table, the key it declares (if any), and its rows in order. */
export interface PlacementSide {
  readonly table: string;
  readonly key: string | undefined;
  readonly rows: readonly Row[];
}

/** A placement that can be made: the counts, and how to lay a column of computed values onto the target's rows. */
export interface Placing {
  readonly placement: RowPlacement;
  /** One value per target row, in the target's order: the value computed for its key, or `null`. */
  readonly place: (values: readonly unknown[]) => unknown[];
}

/** The opening every refusal shares: what was asked, and why identity is the only way across. */
function asked(analysisId: string, computedOver: string, landsOn: string): string {
  return `analysis "${analysisId}" was run over table "${computedOver}" and lands its columns on table "${landsOn}", so each value can be placed only on the row it was computed from, by that row's key`;
}

/**
 * The refusal for a side with no key — or `undefined` when both declare one.
 * Judged from the declarations alone, before a row of the target is read.
 */
export function keyRefusal(analysisId: string, computedOver: { readonly table: string; readonly key: string | undefined }, landsOn: { readonly table: string; readonly key: string | undefined }): string | undefined {
  const keyless = [computedOver, landsOn].filter((side) => side.key === undefined).map((side) => side.table);
  if (keyless.length === 0) return undefined;
  const which = keyless.length === 1 ? `table "${keyless[0]!}" declares no key` : `neither "${keyless[0]!}" nor "${keyless[1]!}" declares a key`;
  const declare = keyless.map((table) => `data.${table}.key`).join(' and ');
  return `${asked(analysisId, computedOver.table, landsOn.table)} — and ${which}, so nothing was written by position and nothing landed. Declare ${declare}, or run "${analysisId}" over "${landsOn.table}".`;
}

/** A row's identity, or `undefined` when its key cell is empty (a row with no key names no row). */
function identityOf(row: Row, key: string): string | undefined {
  const cell = cellOf(row, key);
  return cell === null || cell === undefined ? undefined : keyedRowId(cell);
}

/** Each identity → the one row holding it, or the first identity two rows hold. */
function indexOf(side: PlacementSide, key: string): { readonly at: Map<string, number> } | { readonly repeated: string; readonly count: number } {
  const at = new Map<string, number>();
  for (let row = 0; row < side.rows.length; row += 1) {
    const id = identityOf(side.rows[row]!, key);
    if (id === undefined) continue;
    if (at.has(id)) return { repeated: id, count: side.rows.filter((r) => identityOf(r, key) === id).length };
    at.set(id, row);
  }
  return { at };
}

/**
 * THE JOIN — both sides keyed, one walk each. Answers the placement, or the
 * sentence a repeated key is refused in: a key that names two rows names
 * neither, so no value could be said to be that row's.
 */
export function planPlacement(analysisId: string, computedOver: PlacementSide & { readonly key: string }, landsOn: PlacementSide & { readonly key: string }): Placing | { readonly refusal: string } {
  const source = indexOf(computedOver, computedOver.key);
  const target = indexOf(landsOn, landsOn.key);
  for (const [side, index] of [[computedOver, source], [landsOn, target]] as const) {
    if ('repeated' in index) {
      return {
        refusal: `${asked(analysisId, computedOver.table, landsOn.table)} — and table "${side.table}" holds the key "${index.repeated}" (column "${side.key}") on ${String(index.count)} rows; a key that names two rows names neither, so nothing was written and nothing landed. Make "${side.key}" unique on "${side.table}", or run "${analysisId}" over "${landsOn.table}".`,
      };
    }
  }
  const sourceAt = (source as { readonly at: Map<string, number> }).at;
  const targetAt = (target as { readonly at: Map<string, number> }).at;
  /** target row → the computed row whose value it takes, or -1 */
  const from = new Int32Array(landsOn.rows.length).fill(-1);
  let placed = 0;
  for (const [id, row] of targetAt) {
    const computed = sourceAt.get(id);
    if (computed === undefined) continue;
    from[row] = computed;
    placed += 1;
  }
  const placement: RowPlacement = {
    computedOver: computedOver.table,
    landsOn: landsOn.table,
    keys: { computedOver: computedOver.key, landsOn: landsOn.key },
    rows: landsOn.rows.length,
    placed,
    missing: landsOn.rows.length - placed,
    unplaced: computedOver.rows.length - placed,
  };
  const place = (values: readonly unknown[]): unknown[] => Array.from(from, (row) => (row < 0 ? null : (values[row] ?? null)));
  return { placement, place };
}
