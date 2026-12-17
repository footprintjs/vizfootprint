import { readSavedRows, type RowsReads, type SavedRowsPlace, type SavedRowsResult } from '../../savedRows.js';
import { rowsAt as positionRowsAt } from '../../positionRows.js';
import { readMomentRows, type MomentRowsResult } from '../../momentRows.js';
import { addressesOf, labelAt } from '../../layers.js';
import type { LiveSession } from '../state.js';
import { recordAt } from '../navigation/lookups.js';
import { selectionsAtTip } from '../navigation/compare.js';
import { relationsAt } from '../read/providers.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { sessionPlace, holdsView, tableFor, frameOf } from '../read/views.js';
import { windowOf } from '../read/query.js';

export async function savedRows(session: LiveSession, savedId: string): Promise<SavedRowsResult> {
  return readSavedRows(savedId, { ...rowsReads(session), saved: (id) => session.runtime.saved.list.find((c) => c.id === id) });
}

export async function rowsAt(session: LiveSession, commitId: string): Promise<MomentRowsResult> {
  return readMomentRows(commitId, {
    ...rowsReads(session),
    selectionsAt: (id) => (recordAt(session, id) === undefined ? undefined : selectionsAtTip(session, id)),
    // the one rule for reading a position again (`../../positionRows.ts`), asked at the CITED commit, never the cursor's;
    // a table no source answers has no version to compare, so it reads as it stands (`PositionJudgement · rowsHere`)
    standingAt: (id, table) => (session.runtime.sources[table] === undefined ? {} : positionRowsAt(recordAt(session, id)!, table, session.position.tableDataOf(table))),
  });
}

/** What the one rows read asks of this session (`../../savedRows.ts` · `RowsReads`), at the cursor. */
export function rowsReads(session: LiveSession): RowsReads {
  const table = session.defaultTable;
  return {
    table,
    holdsView: (viewId) => holdsView(session, viewId),
    tableFor: (viewId) => tableFor(session, viewId),
    columns: () => effectiveColumnsOf(session, table),
    tablesHere: () => session.tablesAt(),
    relations: () => relationsAt(session),
    places: () => rowPlaces(session),
    window: (query, also, stood) => windowOf(session, query, also, stood),
  };
}

/**
 * Every address that DRAWS rows, with its table and the name a person knows
 * it by: each view that is not a picture (a picture draws none) and not a
 * frame (a frame draws through its layers), then each layer.
 */
export function rowPlaces(session: LiveSession): readonly SavedRowsPlace[] {
  const out: SavedRowsPlace[] = [];
  for (const address of addressesOf(session.runtime.views.values())) {
    if (sessionPlace(session, address)!.view.picture !== undefined || frameOf(session, address) !== undefined) continue;
    const label = labelAt(session.runtime.views, address);
    out.push({ address, table: tableFor(session, address), ...(label !== undefined ? { label } : {}) });
  }
  return out;
}
