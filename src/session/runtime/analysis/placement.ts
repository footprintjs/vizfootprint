import { handedRowsRefusal, keyRefusal, planPlacement, sameRows, type Placing } from '../../rowPlacement.js';
import type { AnalysisOutput } from '../../../analysis/index.js';
import type { Row } from '../../../data/index.js';
import type { ReadRefusal } from '../../viewReadTypes.js';
import type { LiveSession } from '../state.js';
import { keyOf } from '../read/providers.js';
import { allRows } from '../read/engine.js';

/** Where a run's per-row values land (`placementFor`): joined, refused in words, unreadable, or in row order (`undefined`). */
export type Placed = Placing | { readonly refusal: string } | ReadRefusal | undefined;

/**
 * WHERE A RUN'S PER-ROW VALUES LAND (`../../rowPlacement.ts`) — asked after the
 * run and before its commit, by both doors that land a column (`declareAnalysis`
 * and `replay`), so a replayed act places its values the way the act did.
 *
 * `undefined`, SYNCHRONOUSLY, when the run read the table its columns land on
 * and no caller handed it rows: the row order is the identity, the values land
 * in it exactly as they always have, and the act's commit is not moved by a
 * single tick. Also `undefined` for a table that is not a table here — nothing
 * can be written there, and the landing door says so as it always did.
 *
 * Otherwise the rows the values were computed on are placed by identity:
 * - over ANOTHER table, the two tables are joined by their keys, or the act is
 *   refused in a sentence when either has none;
 * - over rows a caller HANDED it, they are joined by the table's key; on a
 *   table with no key they land only when they are exactly its own rows in its
 *   order (`sameRows`), and the act is refused in a sentence otherwise.
 * A value is never written by position onto a row it was not computed from.
 */
export function placementFor(session: LiveSession, analysisId: string, readTable: string, rows: readonly Row[], output: AnalysisOutput, handed: boolean): Placed | Promise<Placed> {
  if (output.as !== 'columns') return undefined;
  const sameTable = output.table === readTable;
  if (sameTable && !handed) return undefined;
  const tables = session.tablesAt();
  if (!tables.includes(output.table)) return undefined;
  // handed rows are said as handed (`RowPlacement.handed`), never as rows the act read from `readTable`
  const from = { table: readTable, key: tables.includes(readTable) ? keyOf(session, readTable) : undefined, rows, handed };
  const onto = { table: output.table, key: keyOf(session, output.table) };
  if (!sameTable) {
    const refusal = keyRefusal(analysisId, from, onto);
    if (refusal !== undefined) return { refusal };
  }
  return placeOnRowsOf(session, analysisId, from, onto);
}

/** The read half of {@link placementFor}: the target's rows at the cursor, then the join — or, on a keyless table, the handed rows checked against its own. */
export async function placeOnRowsOf(session: LiveSession, analysisId: string, from: { readonly table: string; readonly key: string | undefined; readonly rows: readonly Row[]; readonly handed: boolean }, onto: { readonly table: string; readonly key: string | undefined }): Promise<Placed> {
  const rows = from.rows;
  const target = await allRows(session, onto.table);
  if ('rejected' in target) return { ...target, rejected: `analysis "${analysisId}" lands its columns on table "${onto.table}", whose rows could not be read to place them: ${target.rejected}` };
  // only handed rows over the table they land on reach here keyless (another table is judged by `keyRefusal` first)
  if (onto.key === undefined) return sameRows(rows, target) ? undefined : { refusal: handedRowsRefusal(analysisId, onto.table, rows.length) };
  return planPlacement(analysisId, { ...from, key: from.key! }, { ...onto, key: onto.key, rows: target });
}
