/**
 * `rows` — the rows behind a view (or a table), through the session's one
 * window door (`viewQuery`): a view's rows under the selections that reach it,
 * a table's under every selection in force. A READ: nothing lands.
 *
 * BOUNDED, AND SAYS SO. At most `ROWS_LIMIT` rows per call; a text cell past
 * `ROWS_CELL_CHARACTERS` is cut and counted under `cut`. Every answer says
 * `rows`, `shown` and `of`, so a cut list never reads as the whole.
 *
 * SAYS WHAT IT WAS READ UNDER. `under` lists the selections that narrowed the
 * rows, in the shape `whats_here` lists selections in force
 * (`activeSelections`, the session's `selectionInfoOf`): `of` is the count
 * under them, never the whole table unless `under` is empty. A page past the
 * end answers the offset asked, `shown: 0` and the true `of`.
 */
import type { InteractionSession, SelectionInfo, ViewQueryResult } from '../../session/index.js';
import { selectionInfoOf } from '../../session/wire.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { heldAt, readyCall, refusedCall } from '../prepared.js';
import { ROWS_CELL_CHARACTERS, ROWS_DEFAULT_LIMIT, ROWS_LIMIT } from './menu.js';
import { addressesOf, columnsOf, gestureRefusal, tableOf, unknownColumn, unknownTable, unknownView } from './names.js';

const isCount = (v: unknown, least: number, most = Number.MAX_SAFE_INTEGER): v is number => Number.isInteger(v) && (v as number) >= least && (v as number) <= most;

export async function prepareRows(session: InteractionSession, args: Record<string, unknown>): Promise<VizPrepared> {
  const { viewId, table, sort, limit, offset } = args;
  const invalid = (detail: string) => refusedCall(gestureRefusal('PAYLOAD_INVALID', detail));
  if ((viewId === undefined) === (table === undefined)) return invalid('rows requires a viewId or a table, not both');
  if (viewId !== undefined && typeof viewId !== 'string') return invalid('rows.viewId must be a string');
  if (table !== undefined && typeof table !== 'string') return invalid('rows.table must be a string');
  if (limit !== undefined && !isCount(limit, 1, ROWS_LIMIT)) return invalid(`rows.limit must be a whole number from 1 to ${ROWS_LIMIT}`);
  if (offset !== undefined && !isCount(offset, 0)) return invalid('rows.offset must be a whole number, 0 or more');
  const order = sort as { field?: unknown; order?: unknown } | undefined;
  if (order !== undefined && (typeof order.field !== 'string' || (order.order !== 'asc' && order.order !== 'desc'))) {
    return invalid('rows.sort must be { field, order: "asc" | "desc" }');
  }
  const overview = await session.overview();
  let from: string;
  if (typeof viewId === 'string') {
    const known = addressesOf(overview);
    if (!known.some((k) => k.name === viewId)) return refusedCall(unknownView(viewId, known));
    from = tableOf(overview, viewId);
  } else {
    from = table as string;
    if (!(from in overview.columns)) return refusedCall(unknownTable(from, overview));
  }
  if (order !== undefined && !columnsOf(overview, from).some((c) => c.field === order.field)) return refusedCall(unknownColumn(order.field as string, overview, from));
  const query = {
    ...(typeof viewId === 'string' ? { viewId } : { table: from }),
    ...(order !== undefined ? { sort: [{ field: order.field as string, dir: order.order as 'asc' | 'desc' }] } : {}),
    limit: (limit as number | undefined) ?? ROWS_DEFAULT_LIMIT,
    offset: (offset as number | undefined) ?? 0,
  };
  return readyCall('rows', () => windowOf(session, from, query), heldAt(session));
}

async function windowOf(session: InteractionSession, table: string, query: Parameters<InteractionSession['viewQuery']>[0] & { limit: number; offset: number }): Promise<VizToolResult> {
  const window = await session.viewQuery(query);
  if (!window.ok) return gestureRefusal('UNREADABLE', window.rejected);
  let cut = 0;
  const rows = window.rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => {
    if (typeof v !== 'string' || [...v].length <= ROWS_CELL_CHARACTERS) return [k, v];
    cut += 1;
    return [k, [...v].slice(0, ROWS_CELL_CHARACTERS).join('') + '…'];
  })));
  return {
    ok: true,
    ...(query.viewId !== undefined ? { viewId: query.viewId } : {}),
    table,
    columns: window.columns,
    rows,
    shown: rows.length,
    of: window.count,
    // the offset asked: a page past the end is an empty page there, never the last page
    offset: query.offset,
    under: underOf(window),
    ...(cut > 0 ? { cut } : {}),
    ...(window.notJudged !== undefined ? { notJudged: window.notJudged } : {}),
  };
}

/** The selections that narrowed a window's rows: the clauses that filtered (judged on this table), as `whats_here` lists a selection. */
function underOf(window: Extract<ViewQueryResult, { ok: true }>): SelectionInfo[] {
  return window.clauses.filter((c) => c.response === 'filter' && c.narrowed === undefined).map((c) => selectionInfoOf(c.from, c.clause));
}
