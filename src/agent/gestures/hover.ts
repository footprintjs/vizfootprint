/**
 * `hover` — point at one mark without selecting it. A READ: the answer says
 * what the mark holds now, `{ viewId, table, rows, of }`, counted by the
 * session (`countMark`) under the selections that reach the view.
 *
 * THE LAW: a hover never reaches the record. Nothing lands, no gap is filed
 * (a refusal is a sentence at prepare), and nothing is kept: after any number
 * of hovers the commits, the gaps, `whats_here` and a checkpoint are those of a
 * session that never hovered (`hover.test.ts`, "THE LAW").
 *
 * A value is a text, a finite number or a boolean; one of a kind the column
 * cannot hold is refused in the words a select of it is refused in (the
 * session's `countMark`, one owner). The look names row ids for the host to
 * light only when the field is the table's key AND the mark holds rows: a
 * pointer at nothing lights nothing.
 */
import { rowIdText } from '../../data/rowId.js';
import { frameScaleOf, unaddressableClause, unaddressableValueRefusal } from '../../encoding/index.js';
import type { InteractionSession, Overview } from '../../session/index.js';
import type { VizPrepared, VizShowing, VizToolResult } from '../port.js';
import { heldAt, readyCall, refusedCall } from '../prepared.js';
import { addressesOf, columnsOf, gestureRefusal, nearestColumns, tableOf, unknownColumn, unknownView } from './names.js';

export async function prepareHover(session: InteractionSession, args: Record<string, unknown>): Promise<VizPrepared> {
  const viewId = args['viewId'];
  // the end of a pointing: nothing to read, nothing to show
  if (viewId === null) return readyCall('hover', () => ({ ok: true, hover: null }), heldAt(session));
  const field = args['field'];
  const value = args['value'];
  if (typeof viewId !== 'string' || typeof field !== 'string' || !isMarkValue(value)) {
    return refusedCall(gestureRefusal('PAYLOAD_INVALID', 'hover requires viewId (a string, or null to end the pointing), field (a string) and value (a text, a finite number, true or false)'));
  }
  const overview = await session.overview();
  const known = addressesOf(overview);
  if (!known.some((k) => k.name === viewId)) return refusedCall(unknownView(viewId, known));
  const table = tableOf(overview, viewId);
  /* v8 ignore next -- the encoding fold holds a map for every address it lists, an empty one for a view that shows nothing; the arm keeps the type honest */
  const shown = [...new Set(Object.values(overview.encodings[viewId] ?? {}))];
  if (!shown.includes(field)) {
    if (!columnsOf(overview, table).some((c) => c.field === field)) return refusedCall(unknownColumn(field, overview, table));
    return refusedCall(gestureRefusal('NOT_SHOWN',
      shown.length === 0 ? `view ${JSON.stringify(viewId)} shows no field on a channel now, so it has no mark to point at`
        : `view ${JSON.stringify(viewId)} shows ${JSON.stringify(field)} on no channel now — it shows ${shown.map((f) => JSON.stringify(f)).join(', ')}`,
      nearestColumns(field, overview, table, shown)));
  }
  // a value the column cannot hold is refused at prepare, in the words a select of it is refused in (one owner)
  const column = columnsOf(overview, table).find((c) => c.field === field)!;
  const scale = frameScaleOf(column.type);
  const unaddressable = unaddressableClause('point', value, scale);
  if (unaddressable !== null) return refusedCall(gestureRefusal('UNADDRESSABLE_VALUE', unaddressableValueRefusal(`view "${viewId}"`, field, 'point', scale!, unaddressable.delivered)));
  const look: VizShowing = { kind: 'look', viewId, field, value, ...(await rowsNamed(session, overview, viewId, table, field, value)) };
  return readyCall('hover', () => countOf(session, viewId, field, value), heldAt(session), undefined, [look]);
}

/** What a mark can be: the values `countMark` counts. */
const isMarkValue = (value: unknown): value is string | number | boolean =>
  typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value));

/**
 * The call names row ids only when its field is the table's declared key — then its value is one, read by the one
 * reading of a row id (`rowIdText`), as the chart that lights it names its rows — and that row is there under the
 * selections that reach the view: counted by the same read the land makes, which leaves no trace. A value that
 * names no row (`true`, a number past 2^53 - 1 from zero) names no ids.
 */
async function rowsNamed(session: InteractionSession, overview: Overview, viewId: string, table: string, field: string, value: string | number | boolean): Promise<{ rows?: { table: string; ids: string[] } }> {
  const id = rowIdText(value);
  if (overview.keys[table] !== field || id === undefined) return {};
  const counted = await session.countMark({ viewId, field, value });
  return counted.ok && 'rows' in counted && counted.rows > 0 ? { rows: { table, ids: [id] } } : {};
}

async function countOf(session: InteractionSession, viewId: string, field: string, value: string | number | boolean): Promise<VizToolResult> {
  const counted = await session.countMark({ viewId, field, value });
  // judged at prepare against the same reading; a refusal here is the session's own, in its words
  if (!counted.ok) return gestureRefusal('UNREADABLE', counted.rejected);
  return { ...counted, field, value };
}
