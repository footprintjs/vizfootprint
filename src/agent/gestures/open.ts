/**
 * `open` — bring a declared view to the front. "In front" is what the record
 * holds: the layout notes on `layout:dashboard`, `preset: 'focus'` (landed only
 * when it is not already) and `focus: <viewId>` (landed only when another view
 * is in front), as one group. These are the notes the cockpit's own focus
 * gesture lands (`vizfootprint-ui`, `setLayout`), with the same words. Which
 * tab a host shows is the host's to decide (`onScreen`'s `reveal`).
 *
 * Which notes are needed is read at prepare. At the land (`./position.ts`):
 * when the session moved since, nothing is sent (`POSITION_MOVED`); otherwise
 * the group id is made then, from the session, and never reused.
 */
import type { Actor, Cause } from '../../cause/index.js';
import type { AgentCallIdentity } from '../../log/index.js';
import type { DispatchAction, InteractionSession } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { DASHBOARD_LAYOUT } from '../../def/index.js';
import { readyCall, refusedCall } from '../prepared.js';
import { statedIntent } from '../toolCall/action.js';
import { gestureRefusal, named, nearestViews } from './names.js';
import { inTurn, movedSince } from './position.js';

export async function prepareOpen(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizPrepared> {
  const viewId = args['viewId'];
  if (typeof viewId !== 'string') return refusedCall(gestureRefusal('PAYLOAD_INVALID', 'open requires a string viewId'));
  const overview = await session.overview();
  // a view is brought to the front, never a layer: a layer is drawn inside its view
  if (!overview.views.some((v) => v.viewId === viewId)) {
    return refusedCall(gestureRefusal('UNKNOWN_VIEW', `no declared view ${JSON.stringify(viewId)}`, nearestViews(viewId, overview.views.map((v) => named(v.viewId, v.label)))));
  }
  const layout = overview.layouts['dashboard'] ?? {};
  const intent = statedIntent(args);
  const cause = (words: string): Cause => ({ requestedBy: source, computedBy: source, intent: intent ?? words });
  const notes: DispatchAction[] = [];
  if (layout['preset'] !== 'focus') notes.push({ verb: 'navigate', viewId: DASHBOARD_LAYOUT, field: 'preset', value: 'focus', cause: cause('layout = focus') });
  if (layout['focus'] !== viewId) notes.push({ verb: 'navigate', viewId: DASHBOARD_LAYOUT, field: 'focus', value: viewId, cause: cause(`layout = focus on ${viewId}`) });
  const at = overview.asOf;
  // what is shown is what lands, but for the group id, which only the land can know
  return readyCall('open', () => inTurn(session, () => landNotes(session, source, viewId, notes, at, agentCall, correlationId)), undefined, notes.map((act) => ({ kind: 'act', act })));
}

async function landNotes(session: InteractionSession, source: Actor, viewId: string, notes: readonly DispatchAction[], at: string, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizToolResult> {
  const moved = movedSince(session, at);
  if (moved !== undefined) return moved;
  // a host's own turn label names the group when it gave one; else several notes are one group, its id made now
  const group = correlationId ?? (notes.length > 1 ? `open#${session.log.records.length}` : undefined);
  const acts = group === undefined ? notes : notes.map((n) => ({ ...n, correlationId: group }) as DispatchAction);
  const landed: string[] = [];
  for (const act of acts) {
    const r = await session.dispatch(act, { as: source, ...(agentCall !== undefined ? { agentCall } : {}) });
    // a later note is not landed over a refused one: the view would not be in front
    if (!r.ok) return { ok: false, gap: r.rejection, ...(landed.length > 0 ? { landed } : {}) };
    /* v8 ignore next -- a layout note lands its commit; the arm keeps the type honest */
    if (r.commit !== undefined) landed.push(r.commit.id);
  }
  return { ok: true, front: viewId, landed };
}
