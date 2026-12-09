/**
 * `clear_all` — every selection in force cleared as one gesture. The rule (which
 * acts, in which order, one group when more than one) is the session's
 * (`clearAllActions`, `../../session/clearAll.ts`); this file reads what is in
 * force at prepare, hands those clears out as `shows`, and lands them.
 *
 * At the land (`./position.ts`): each clear is sent with the position it
 * expects, and the session refuses it at the commit when it stands elsewhere.
 * The first refused that way stops the call: `POSITION_MOVED`, with only what
 * this call's own clears cleared. So a second land of the same prepared call,
 * or a clear a person made between two of this call's, never lands a clear of
 * nothing. The group id is made at the land, from the session.
 */
import type { Actor, Cause } from '../../cause/index.js';
import type { AgentCallIdentity, Approval } from '../../log/index.js';
import { clearAllActions, type InteractionSession, type SelectionInfo } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { readyCall } from '../prepared.js';
import { statedIntent } from '../toolCall/action.js';
import { positionAfter, positionMoved, positionOf } from './position.js';

/** The words a clear rides when the call gives none: the screen's own for the same gesture. */
export const CLEAR_ALL_WORDS = 'clear all';

/** The group id of a clear of several selections when the host gave none: made at the land, one per position of the log, never reused. */
export const clearAllGroup = (session: InteractionSession): string => `clear-all#${session.log.records.length}`;

export async function prepareClearAll(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizPrepared> {
  const overview = await session.overview();
  const live = overview.activeSelections;
  const cause: Cause = { requestedBy: source, computedBy: source, intent: statedIntent(args) ?? CLEAR_ALL_WORDS };
  const plan: Plan = { session, source, live, cause, at: overview.asOf, agentCall, correlationId };
  // what is shown is what lands, but for the group id and the position, which only the land can know
  const shown = clearAllActions(live, cause);
  // a host may land the clears with an approval, on every one of them, or decline the call
  const held = { session, at: plan.at, asked: { by: source, ...(agentCall !== undefined ? { agentCall } : {}), acts: shown } };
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

async function landAll(plan: Plan, approval: Approval | undefined): Promise<VizToolResult> {
  const { session, source, live, agentCall } = plan;
  const made = clearAllActions(live, plan.cause, () => clearAllGroup(session));
  // a host's own turn label names the group when it gave one, as it does for every act of its call
  const acts = plan.correlationId === undefined ? made : made.map((act) => ({ ...act, correlationId: plan.correlationId }));
  const group = acts[0]?.correlationId;
  const grouped = group !== undefined ? { correlationId: group } : {};
  const cleared: { viewId: string; commit: string }[] = [];
  const refused: { viewId: string; gap: unknown }[] = [];
  // where this call expects the session to stand: where prepare read it, then where its own last clear left it
  let expected = plan.at;
  for (const [i, act] of acts.entries()) {
    const viewId = act.viewId;
    const r = await session.dispatch({ ...act, asOf: expected }, { as: source, ...(agentCall !== undefined ? { agentCall } : {}), ...(approval !== undefined ? { approval } : {}) });
    if (!r.ok) {
      // the session moved under this call: nothing more is sent, and only this call's own clears are claimed
      const now = positionOf(session);
      if (r.rejection.code === 'stale-offer' && now !== expected) return { ...positionMoved(expected, now, acts.length - i, acts.length), cleared, ...(cleared.length > 0 ? grouped : {}) };
      // any other refusal is the session's word on that one clear: every other one is still cleared
      refused.push({ viewId, gap: r.rejection });
      continue;
    }
    /* v8 ignore next -- a clear of a live clause lands its commit; the arm keeps the type honest */
    if (r.commit === undefined) continue;
    cleared.push({ viewId, commit: r.commit.id });
    expected = positionAfter(r.commit.id);
  }
  return { ok: refused.length === 0, cleared, ...grouped, ...(refused.length > 0 ? { refused } : {}) };
}
