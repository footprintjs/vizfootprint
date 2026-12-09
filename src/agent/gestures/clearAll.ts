/**
 * `clear_all` — every selection in force cleared as one gesture. The rule (which
 * acts, in which order, one group when more than one) is the session's
 * (`clearAllActions`, `../../session/clearAll.ts`); this file reads what is in
 * force at prepare, hands those clears out as `shows`, and lands them.
 *
 * At the land (`./position.ts`): when the session moved since prepare, nothing
 * is sent (`POSITION_MOVED`); otherwise the group id is made then, from the
 * session, so no two lands share one, and each clear answers the offer of the
 * position it lands at, as the session's own replay does. So a second land of
 * the same prepared call, or one landed after another act, clears nothing.
 */
import type { Actor, Cause } from '../../cause/index.js';
import type { AgentCallIdentity } from '../../log/index.js';
import { clearAllActions, type DispatchAction, type InteractionSession, type Offer, type SelectionInfo } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { readyCall } from '../prepared.js';
import { statedIntent } from '../toolCall/action.js';
import { inTurn, movedSince, positionOf } from './position.js';

/** The words a clear rides when the call gives none: the screen's own for the same gesture. */
export const CLEAR_ALL_WORDS = 'clear all';

/** The group id of a clear of several selections when the host gave none: made at the land, one per position of the log, never reused. */
export const clearAllGroup = (session: InteractionSession): string => `clear-all#${session.log.records.length}`;

export async function prepareClearAll(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizPrepared> {
  const overview = await session.overview();
  const live = overview.activeSelections;
  const cause: Cause = { requestedBy: source, computedBy: source, intent: statedIntent(args) ?? CLEAR_ALL_WORDS };
  const plan: Plan = { session, source, live, cause, offers: overview.offers, at: overview.asOf, agentCall, correlationId };
  // what is shown is what lands, but for the group id and the offer, which only the land can know
  return readyCall('clear_all', () => inTurn(session, () => landAll(plan)), undefined, clearAllActions(live, cause).map((act) => ({ kind: 'act', act })));
}

interface Plan {
  readonly session: InteractionSession;
  readonly source: Actor;
  readonly live: readonly SelectionInfo[];
  readonly cause: Cause;
  readonly offers: readonly Offer[];
  /** The position the selections in force were read at. */
  readonly at: string;
  readonly agentCall: AgentCallIdentity | undefined;
  readonly correlationId: string | undefined;
}

async function landAll(plan: Plan): Promise<VizToolResult> {
  const { session, source, live, agentCall } = plan;
  const moved = movedSince(session, plan.at);
  if (moved !== undefined) return moved;
  const made = clearAllActions(live, plan.cause, () => clearAllGroup(session));
  // a host's own turn label names the group when it gave one, as it does for every act of its call
  const acts = plan.correlationId === undefined ? made : made.map((act) => ({ ...act, correlationId: plan.correlationId }));
  const group = acts[0]?.correlationId;
  const cleared: { viewId: string; commit: string }[] = [];
  const refused: { viewId: string; gap: unknown }[] = [];
  // every selection is still cleared whatever any one of them answers
  for (const [i, act] of acts.entries()) {
    const viewId = act.viewId;
    const r = await session.dispatch(offered(plan, act, live[i]!), { as: source, ...(agentCall !== undefined ? { agentCall } : {}) });
    if (!r.ok) {
      refused.push({ viewId, gap: r.rejection });
      continue;
    }
    /* v8 ignore next -- a clear of a live clause lands its commit; the arm keeps the type honest */
    if (r.commit !== undefined) cleared.push({ viewId, commit: r.commit.id });
  }
  return { ok: refused.length === 0, cleared, ...(group !== undefined ? { correlationId: group } : {}), ...(refused.length > 0 ? { refused } : {}) };
}

/**
 * A clear answers the offer of the position it lands at when its view offers that kind: the person chose the
 * clear, and the offer is only the position's stamp (the session's replay keeps the same law). A view with no
 * such voice is sent as it is, and a session that requires an offer refuses it in its own words.
 */
function offered(plan: Plan, act: Extract<DispatchAction, { verb: 'select' | 'filter' }>, selection: SelectionInfo): DispatchAction {
  const voiced = plan.offers.some((o) => o.viewId === selection.viewId && o.kind === selection.kind);
  return voiced ? { ...act, asOf: positionOf(plan.session) } : act;
}
