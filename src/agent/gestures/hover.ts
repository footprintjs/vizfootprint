/**
 * `hover` — point at one mark without selecting it. A READ: the answer says
 * what the mark holds now, `{ viewId, table, rows, of }`, counted by the
 * session (`countMark`) under the selections that reach the view.
 *
 * THE LAW: a hover never reaches the record. Nothing lands, no gap is filed
 * (a refusal is a sentence at prepare), and nothing is kept: after any number
 * of hovers the commits, the gaps, `whats_here` and a checkpoint are those of a
 * session that never hovered (`hover.test.ts`, "THE LAW").
 */
import type { InteractionSession, Overview } from '../../session/index.js';
import type { VizPrepared, VizShowing, VizToolResult } from '../port.js';
import { readyCall, refusedCall } from '../prepared.js';
import { isScalarValue } from '../toolCall/shapes.js';
import { addressesOf, columnsOf, gestureRefusal, nearestColumns, tableOf, unknownColumn, unknownView } from './names.js';

export async function prepareHover(session: InteractionSession, args: Record<string, unknown>): Promise<VizPrepared> {
  const viewId = args['viewId'];
  // the end of a pointing: nothing to read, nothing to show
  if (viewId === null) return readyCall('hover', () => ({ ok: true, hover: null }));
  const field = args['field'];
  if (typeof viewId !== 'string' || typeof field !== 'string' || !('value' in args) || !isScalarValue(args['value'])) {
    return refusedCall(gestureRefusal('PAYLOAD_INVALID', 'hover requires viewId (a string, or null to end the pointing), field (a string) and value (a text, a number, true, false or null)'));
  }
  const value = args['value'];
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
  const look: VizShowing = { kind: 'look', viewId, field, value, ...rowsNamed(overview, table, field, value) };
  return readyCall('hover', () => countOf(session, viewId, field, value), undefined, [look]);
}

/** The call names row ids only when its field is the table's declared key: then its value is one. */
function rowsNamed(overview: Overview, table: string, field: string, value: unknown): { rows?: { table: string; ids: string[] } } {
  return overview.keys[table] === field && (typeof value === 'string' || typeof value === 'number') ? { rows: { table, ids: [String(value)] } } : {};
}

async function countOf(session: InteractionSession, viewId: string, field: string, value: unknown): Promise<VizToolResult> {
  const counted = await session.countMark({ viewId, field, value });
  if (!counted.ok) return gestureRefusal('UNREADABLE', counted.rejected);
  return { ...counted, field, value };
}
