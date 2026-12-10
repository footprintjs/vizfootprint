/**
 * `hover` — point at one mark, one whole column or one whole view without
 * selecting anything. A READ: the answer says what the look holds now,
 * `{ viewId, table, rows, of }`, counted by the session under the selections
 * that reach the view: `of` is the view's rows; `rows` the mark's
 * (`countMark`), the rows that hold a value in the column, or all of them for
 * the view (`countRows`).
 *
 * THE LAW: a hover (of a mark, a column or a view) never reaches the record. Nothing lands, no gap is filed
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
import { layerAddress } from '../../def/index.js';
import { readsOwnTable } from '../../def/layers.js';
import { frameScaleOf, unaddressableClause, unaddressableValueRefusal } from '../../encoding/index.js';
import type { InteractionSession, Overview } from '../../session/index.js';
import type { VizLooksAt, VizPrepared, VizShowing, VizToolResult } from '../port.js';
import { heldAt, readyCall, refusedCall } from '../prepared.js';
import { addressesOf, columnsOf, gestureRefusal, nearestColumns, tableOf, unknownColumn, unknownView } from './names.js';

export async function prepareHover(session: InteractionSession, args: Record<string, unknown>): Promise<VizPrepared> {
  const viewId = args['viewId'];
  // the end of a pointing: nothing to read, nothing to show
  if (viewId === null) return readyCall('hover', () => ({ ok: true, hover: null }), heldAt(session));
  const field = args['field'];
  const value = args['value'];
  // a look at the whole view (no field) or at a whole column (a field, no value); a value with no field is no look
  const whole = value === undefined && (field === undefined || typeof field === 'string');
  if (typeof viewId !== 'string' || (!whole && (typeof field !== 'string' || !isMarkValue(value)))) {
    return refusedCall(gestureRefusal('PAYLOAD_INVALID', 'hover requires viewId (a string, or null to end the pointing); then field (a string) to look at a column, and value (a text, a finite number, true or false) to look at one mark'));
  }
  const overview = await session.overview();
  const known = addressesOf(overview);
  if (!known.some((k) => k.name === viewId)) return refusedCall(unknownView(viewId, known));
  const table = tableOf(overview, viewId);
  if (whole) return prepareWholeLook(session, overview, viewId, table, field as string | undefined);
  return prepareMarkLook(session, overview, viewId, table, field as string, value as string | number | boolean);
}

/** A look at one mark: judged above to be a text field and one value. */
async function prepareMarkLook(session: InteractionSession, overview: Overview, viewId: string, table: string, field: string, value: string | number | boolean): Promise<VizPrepared> {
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

/**
 * A look at a whole view, or at one whole column of it: no mark, so no row is named and nothing is lit. A column is
 * any column of the view's table: what the view draws it on (an axis, a legend, a header) is the screen's to say,
 * and the counts are true of it under the selections that reach the view whether a chart draws it or not.
 */
function prepareWholeLook(session: InteractionSession, overview: Overview, viewId: string, table: string, field: string | undefined): VizPrepared {
  // a FRAME reads no rows at its own address (../../def/README.md law 6a, `readsOwnTable`, the one owner): counted there
  // it would be the default table's rows, which it never draws, and the session refuses that read at the land. So it
  // is refused here, before anything is shown, naming the layers that do read
  const frame = framedLayers(overview, viewId);
  if (frame !== undefined) {
    return refusedCall(gestureRefusal('NOT_SHOWN', `view ${JSON.stringify(viewId)} reads only through its layers, so it has no rows of its own to point at — point at one of them: ${frame.join(', ')}`,
      frame.map((address) => ({ viewId: address }))));
  }
  if (field !== undefined && !columnsOf(overview, table).some((c) => c.field === field)) return refusedCall(unknownColumn(field, overview, table));
  const looksAt: VizLooksAt = field === undefined ? { viewId } : { viewId, field };
  return readyCall('hover', () => rowsOf(session, viewId, field), heldAt(session), undefined, undefined, looksAt);
}

/** The layer addresses a view reads through when it reads no rows at its own address (a frame); `undefined` for any other address. */
function framedLayers(overview: Overview, viewId: string): readonly string[] | undefined {
  const view = overview.views.find((v) => v.viewId === viewId);
  if (view === undefined || readsOwnTable({ layers: view.layers, initial: overview.encodings[viewId] })) return undefined;
  return view.layers!.map((l) => layerAddress(viewId, l.layerId));
}

async function rowsOf(session: InteractionSession, viewId: string, field: string | undefined): Promise<VizToolResult> {
  const counted = await session.countRows(field === undefined ? { viewId } : { viewId, field });
  // the view, the column and a frame were judged at prepare; a refusal here is the session's own (a refresh while the
  // rows were counted), in its words
  if (!counted.ok) return gestureRefusal('UNREADABLE', counted.rejected);
  return field === undefined ? counted : { ...counted, field };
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
