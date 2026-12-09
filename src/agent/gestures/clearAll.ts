/**
 * `clear_all` — every selection in force cleared as one gesture. The rule (which
 * acts, in which order, under one `correlationId`) is the session's
 * (`clearAllActions`, `../../session/clearAll.ts`); this file reads what is in
 * force at prepare, hands the acts out as `shows`, and lands exactly those.
 */
import type { Cause } from '../../cause/index.js';
import type { Actor } from '../../cause/index.js';
import type { AgentCallIdentity } from '../../log/index.js';
import { clearAllActions, type DispatchAction, type InteractionSession } from '../../session/index.js';
import type { VizPrepared, VizToolResult } from '../port.js';
import { readyCall } from '../prepared.js';

/** The words a clear rides when the call gives none: the screen's own for the same gesture. */
export const CLEAR_ALL_WORDS = 'clear all';

/** The group id a clear of several selections carries when the host gave none: one per position of the log, never reused. */
export const clearAllGroup = (session: InteractionSession): string => `clear-all#${session.log.records.length}`;

export async function prepareClearAll(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined, correlationId: string | undefined): Promise<VizPrepared> {
  const live = (await session.overview()).activeSelections;
  const intent = typeof args['intent'] === 'string' ? args['intent'] : CLEAR_ALL_WORDS;
  const cause: Cause = { requestedBy: source, computedBy: source, intent };
  // one selection is one step, stored as a single clear is; several are one group
  const group = correlationId ?? (live.length > 1 ? clearAllGroup(session) : undefined);
  const acts = clearAllActions(live, cause, group);
  return readyCall('clear_all', () => landAll(session, source, acts, agentCall, group), undefined, acts.map((act) => ({ kind: 'act', act })));
}

async function landAll(session: InteractionSession, source: Actor, acts: readonly DispatchAction[], agentCall: AgentCallIdentity | undefined, group: string | undefined): Promise<VizToolResult> {
  const cleared: { viewId: string; commit: string }[] = [];
  const refused: { viewId: string; gap: unknown }[] = [];
  // every selection is still cleared whatever any one of them answers
  for (const act of acts) {
    const viewId = (act as { readonly viewId: string }).viewId;
    const r = await session.dispatch(act, { as: source, ...(agentCall !== undefined ? { agentCall } : {}) });
    if (!r.ok) {
      refused.push({ viewId, gap: r.rejection });
      continue;
    }
    /* v8 ignore next -- a clear of a live clause lands its commit; the arm keeps the type honest */
    if (r.commit !== undefined) cleared.push({ viewId, commit: r.commit.id });
  }
  return { ok: refused.length === 0, cleared, ...(group !== undefined ? { correlationId: group } : {}), ...(refused.length > 0 ? { refused } : {}) };
}
