/**
 * WHICH CALL MADE A MOVE, KEPT BESIDE THE ROWS — NEVER ON ONE.
 *
 * `session.seek(id, actor, { agentCall })` names the call that moved the
 * cursor. The move's journal row stays exactly `{ kind: 'seek', to, … }`; the
 * identity is kept here, keyed by the row's id, as path-event origins are kept
 * beside their rows (`./pathOrigin/pairs.ts`). A checkpoint writes one optional
 * part, `moveCalls: { [rowId]: { toolCallId, runId? } }`, present only when at
 * least one move has an identity; a restore checks every value with the strict
 * `parseAgentCall` and refuses a key that names no seek row. `history.at()` and
 * every reader never see it.
 *
 * A release that predates this part restores such a checkpoint and ignores the
 * part (pinned by `./seekAgentCall.test.mjs`); the identities are lost when that
 * release writes its next checkpoint.
 */
import { parseAgentCall, type AgentCallIdentity } from '../../log/agentCall.js';
import type { InteractionSession } from '../session.js';
import type { Entry } from './types.js';

const kept = new WeakMap<InteractionSession, Map<string, AgentCallIdentity>>();

/** Start keeping a journal's move identities (empty for a new history; the checked part for a restored one). */
export function keepMoveCalls(session: InteractionSession, calls: Map<string, AgentCallIdentity>): void {
  kept.set(session, calls);
}

/** Keep the identity of the call that made the move recorded as `rowId`. */
export function rememberMoveCall(session: InteractionSession, rowId: string, call: AgentCallIdentity): void {
  // a move gets a row only on a session an ordered history opened, which keeps a map from the start
  kept.get(session)!.set(rowId, call);
}

/** The checkpoint part: present only when at least one move has an identity. */
export function moveCallsPart(session: InteractionSession): { moveCalls?: Record<string, AgentCallIdentity> } {
  const calls = kept.get(session)!;
  return calls.size ? { moveCalls: Object.fromEntries(calls) } : {};
}

/** The part a checkpoint holds, checked: an object of one or more identities, each on a seek row the checkpoint holds. */
export function restoreMoveCalls(data: { readonly moveCalls?: unknown }, rows: readonly Entry[]): Map<string, AgentCallIdentity> {
  const calls = new Map<string, AgentCallIdentity>();
  if (!Object.hasOwn(data, 'moveCalls')) return calls;
  const part = data.moveCalls;
  const inconsistent = () => new Error('ordered checkpoint is inconsistent');
  if (part === null || typeof part !== 'object' || Array.isArray(part)) throw inconsistent();
  const seeks = new Set(rows.filter((row) => row.kind === 'seek').map((row) => row.id));
  for (const [rowId, raw] of Object.entries(part)) {
    const parsed = parseAgentCall(raw);
    if (!seeks.has(rowId) || !parsed.ok) throw inconsistent();
    calls.set(rowId, parsed.identity!);
  }
  if (calls.size === 0) throw inconsistent();
  return calls;
}
