/**
 * `clear_all` — every selection in force cleared as ONE act, one commit. The
 * rule (which selections, in which order, one commit naming them all; one
 * selection is the ordinary clear of that one) is the session's
 * (`clearAllAction`, `../../session/clearAll.ts`); this file reads what is in
 * force at prepare, shows the act that lands, and lands it.
 *
 * At the land (`./position.ts`): the act is sent with the position prepare
 * read, and the session refuses it at the commit when it stands elsewhere:
 * `POSITION_MOVED`, and nothing cleared. So a second land of the same prepared
 * call, or a clear a person made meanwhile, never lands a clear of nothing, and
 * the clear is never half done. Any other refusal is the session's word on the
 * whole act: every selection is listed under `refused`, none under `cleared`.
 */
import type { Actor, Cause } from '../../cause/index.js';
import type { AgentCallIdentity, Approval } from '../../log/index.js';
import { clearAllAction, clearAllActions, type DispatchAction, type InteractionSession, type SelectionInfo } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { askedActs, readyCall } from '../prepared.js';
import { statedIntent } from '../toolCall/action.js';
import { positionMoved, positionOf } from './position.js';

/** The words a clear rides when the call gives none: the screen's own for the same gesture. */
export const CLEAR_ALL_WORDS = 'clear all';

export async function prepareClearAll(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizPrepared> {
  const overview = await session.overview();
  const live = overview.activeSelections;
  const cause: Cause = { requestedBy: source, computedBy: source, intent: statedIntent(args) ?? CLEAR_ALL_WORDS };
  const plan: Plan = { session, source, live, cause, at: overview.asOf, agentCall, correlationId };
  // what is shown is what lands, but for the position, which only the land names
  const shown = actsOf(live, cause);
  // a host may land the clears with an approval, on every one of them, or decline the call
  const held = { session, at: plan.at, ...askedActs(source, agentCall, shown, 'clear_all') };
  return readyCall('clear_all', (approval) => landAll(plan, approval), held, undefined, shown.map((act) => ({ kind: 'act', act })));
}

interface Plan {
  readonly session: InteractionSession;
  readonly source: Actor;
  readonly live: readonly SelectionInfo[];
  readonly cause: Cause;
  /** The position the selections in force were read at. */
  readonly at: string;
  readonly agentCall: AgentCallIdentity | undefined;
  readonly correlationId: string | undefined;
}

/**
 * The one act that clears `live`: the ordinary clear of a lone selection, else
 * one clear of them all that NAMES the views it clears — the shown act says
 * what will go, and lands only those; none for nothing in force.
 */
function actsOf(live: readonly SelectionInfo[], cause: Cause): Extract<DispatchAction, { verb: 'select' | 'filter' }>[] {
  if (live.length === 0) return [];
  return live.length === 1 ? clearAllActions(live, cause) : [clearAllAction(cause, live.map((s) => s.viewId))];
}

async function landAll(plan: Plan, approval: Approval | undefined): Promise<VizToolResult> {
  const { session, source, live, agentCall } = plan;
  // a host's own turn label names the act when it gave one, as it does for every act of its call
  const grouped = plan.correlationId !== undefined ? { correlationId: plan.correlationId } : {};
  const [act] = actsOf(live, plan.cause);
  if (act === undefined) return { ok: true, cleared: [] };
  const r = await session.dispatch({ ...act, ...grouped, asOf: plan.at }, { as: source, ...(agentCall !== undefined ? { agentCall } : {}), ...(approval !== undefined ? { approval } : {}) });
  if (!r.ok) {
    // the session moved under this call: nothing was cleared
    const now = positionOf(session);
    if (r.rejection.code === 'stale-offer' && now !== plan.at) return { ...positionMoved(plan.at, now, 1, 1), cleared: [] };
    // any other refusal is the session's word on the whole act: no selection was cleared
    return { ok: false, cleared: [], refused: live.map((s) => ({ viewId: s.viewId, gap: r.rejection })) };
  }
  /* v8 ignore next -- a clear of a live selection lands its commit; the arm keeps the type honest */
  const commit = r.commit?.id ?? '';
  return { ok: true, cleared: live.map((s) => ({ viewId: s.viewId, commit })), ...grouped };
}
