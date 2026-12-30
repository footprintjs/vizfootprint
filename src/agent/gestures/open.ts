/**
 * `open` — bring a declared view to the front. "In front" is what the record
 * holds: the layout notes on `layout:dashboard`, `preset: 'focus'` (landed only
 * when it is not already) and `focus: <viewId>` (landed only when another view
 * is in front), as one group. These are the notes the cockpit's own focus
 * gesture lands (`vizfootprint/ui`, `setLayout`), with the same words. Which
 * tab a host shows is the host's to decide (`onScreen`'s `reveal`).
 *
 * Which notes are needed is read at prepare. At the land (`./position.ts`):
 * each note is sent with the position it expects, and the session refuses it
 * at the commit when it stands elsewhere; the first refused that way stops the
 * call (`POSITION_MOVED`, with only what this call's own notes landed). The
 * group id is made at the land, from the session, and never reused.
 */
import type { Actor, Cause } from '../../cause/index.js';
import type { AgentCallIdentity, Approval } from '../../log/index.js';
import type { DispatchAction, InteractionSession } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { DASHBOARD_LAYOUT } from '../../def/index.js';
import { messageOf } from '../../session/gapLedger.js';
import { noteLanding } from '../../session/landedThrow.js';
import { askedActs, readyCall, refusedCall } from '../prepared.js';
import { quietly } from '../quietly.js';
import { statedIntent } from '../toolCall/action.js';
import { gestureRefusal, named, nearestViews } from './names.js';
import { positionAfter, positionMoved, positionOf } from './position.js';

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
  // a host may land the notes with an approval, on every one of them, or decline the call
  const held = { session, at, ...askedActs(source, agentCall, notes, 'open') };
  return readyCall('open', (approval) => landNotes(session, source, viewId, notes, at, agentCall, correlationId, approval), held, undefined, notes.map((act) => ({ kind: 'act', act })));
}

async function landNotes(session: InteractionSession, source: Actor, viewId: string, notes: readonly DispatchAction[], at: string, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined, approval: Approval | undefined): Promise<VizToolResult> {
  // a host's own turn label names the group when it gave one; else several notes are one group, its id made now
  const group = correlationId ?? (notes.length > 1 ? `open#${session.log.records.length}` : undefined);
  const acts = group === undefined ? notes : notes.map((n) => ({ ...n, correlationId: group }) as DispatchAction);
  const landed: string[] = [];
  // where this call expects the session to stand: where prepare read it, then where its own last note left it
  let expected = at;
  for (const [i, act] of acts.entries()) {
    let r: Awaited<ReturnType<InteractionSession['dispatch']>>;
    try {
      r = await session.dispatch({ ...act, asOf: expected } as DispatchAction, { as: source, ...(agentCall !== undefined ? { agentCall } : {}), ...(approval !== undefined ? { approval } : {}) });
    } catch (fault) {
      quietly(() => noteEarlier(session, landed, fault)); // the first fault is the one to hand on
      throw fault;
    }
    if (!r.ok) {
      // the session moved under this call: nothing more is sent, and only this call's own notes are claimed
      const now = positionOf(session);
      if (r.rejection.code === 'stale-offer' && now !== expected) {
        return { ...positionMoved(expected, now, acts.length - i, acts.length), landed, ...(landed.length > 0 && group !== undefined ? { correlationId: group } : {}) };
      }
      // a later note is not landed over a refused one: the view would not be in front
      return { ok: false, gap: r.rejection, ...(landed.length > 0 ? { landed } : {}) };
    }
    /* v8 ignore next -- a layout note lands its commit; the arm keeps the type honest */
    if (r.commit === undefined) continue;
    landed.push(r.commit.id);
    expected = positionAfter(r.commit.id);
  }
  return { ok: true, front: viewId, landed };
}

/** Each note is an act of its own, so the session knows of the one that broke and not of those before it. They stay landed, and whoever is told that the call broke is told of them, too. */
function noteEarlier(session: InteractionSession, landed: readonly string[], fault: unknown): void {
  if (landed.length === 0) return;
  noteLanding(session.gapLedger.file('effect-failed', 'navigate', `commit ${landed.join(', ')} landed, but the rest of the opening threw: ${messageOf(fault)}`, landed.at(-1)), fault, landed);
}
