/**
 * `open` — bring a declared view to the front. "In front" is what the record
 * holds: the layout notes on `layout:dashboard`, `preset: 'focus'` (landed only
 * when it is not already) and `focus: <viewId>` (landed only when another view
 * is in front), as one group. These are the notes the cockpit's own focus
 * gesture lands (`vizfootprint-ui`, `setLayout`), with the same words. Which
 * tab a host shows is the host's to decide (`onScreen`'s `reveal`).
 */
import type { Actor, Cause } from '../../cause/index.js';
import type { AgentCallIdentity } from '../../log/index.js';
import type { DispatchAction, InteractionSession } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { readyCall, refusedCall } from '../prepared.js';
import { gestureRefusal, named, nearestViews } from './names.js';

/** The layout scope the cockpit's arrangement lands under, and the address of its notes. */
export const DASHBOARD_LAYOUT = 'layout:dashboard';

export async function prepareOpen(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizPrepared> {
  const viewId = args['viewId'];
  if (typeof viewId !== 'string') return refusedCall(gestureRefusal('PAYLOAD_INVALID', 'open requires a string viewId'));
  const overview = await session.overview();
  // a view is brought to the front, never a layer: a layer is drawn inside its view
  if (!overview.views.some((v) => v.viewId === viewId)) {
    return refusedCall(gestureRefusal('UNKNOWN_VIEW', `no declared view ${JSON.stringify(viewId)}`, nearestViews(viewId, overview.views.map((v) => named(v.viewId, v.label)))));
  }
  const layout = overview.layouts['dashboard'] ?? {};
  const intent = typeof args['intent'] === 'string' ? args['intent'] : undefined;
  const cause = (words: string): Cause => ({ requestedBy: source, computedBy: source, intent: intent ?? words });
  const notes: DispatchAction[] = [];
  if (layout['preset'] !== 'focus') notes.push({ verb: 'navigate', viewId: DASHBOARD_LAYOUT, field: 'preset', value: 'focus', cause: cause('layout = focus') });
  if (layout['focus'] !== viewId) notes.push({ verb: 'navigate', viewId: DASHBOARD_LAYOUT, field: 'focus', value: viewId, cause: cause(`layout = focus on ${viewId}`) });
  const group = correlationId ?? (notes.length > 1 ? `open#${session.log.records.length}` : undefined);
  const acts = group === undefined ? notes : notes.map((n) => ({ ...n, correlationId: group }) as DispatchAction);
  return readyCall('open', () => landNotes(session, source, viewId, acts, agentCall), undefined, acts.map((act) => ({ kind: 'act', act })));
}

async function landNotes(session: InteractionSession, source: Actor, viewId: string, acts: readonly DispatchAction[], agentCall: AgentCallIdentity | undefined): Promise<VizToolResult> {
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
