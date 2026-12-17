/**
 * WHICH CALL MADE A MOVE OR ASKED FOR A DECLINED ACT, KEPT BESIDE THE ROWS — NEVER ON ONE.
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
 * An act someone declined (`../approvedAct.ts`) is kept the same way, in its
 * own part: `declinedCalls`, keyed by the id of its `refused` row (code
 * `declined`), present only when at least one declined act named its call.
 *
 * A release that predates a part restores such a checkpoint and ignores the
 * part (pinned by `./seekAgentCall.test.mjs`); the identities are lost when that
 * release writes its next checkpoint.
 */
import { parseAgentCall, type AgentCallIdentity } from '../../log/agentCall.js';
import type { InteractionSession } from '../contract.js';
import type { Entry } from './types.js';

type Calls = Map<string, AgentCallIdentity>;

/** One checkpoint part of identities kept beside the rows `holds` names. */
function callsBeside<Part extends string>(part: Part, holds: (row: Entry) => boolean) {
  const kept = new WeakMap<InteractionSession, Calls>();
  return {
    /** Start keeping (empty for a new history; the checked part for a restored one). */
    keep(session: InteractionSession, calls: Calls): void {
      kept.set(session, calls);
    },
    /** Keep the identity of the call recorded as `rowId`. */
    remember(session: InteractionSession, rowId: string, call: AgentCallIdentity): void {
      // a row exists only on a session an ordered history opened, which keeps a map from the start
      kept.get(session)!.set(rowId, call);
    },
    /** The checkpoint part: present only when at least one row has an identity. */
    part(session: InteractionSession): { [K in Part]?: Record<string, AgentCallIdentity> } {
      const calls = kept.get(session)!;
      return (calls.size ? { [part]: Object.fromEntries(calls) } : {}) as { [K in Part]?: Record<string, AgentCallIdentity> };
    },
    /** The part a checkpoint holds, checked: an object of one or more identities, each on a row of its kind the checkpoint holds. */
    restore(data: object, rows: readonly Entry[]): Calls {
      const calls: Calls = new Map();
      if (!Object.hasOwn(data, part)) return calls;
      const held: unknown = (data as Record<string, unknown>)[part];
      const inconsistent = () => new Error('ordered checkpoint is inconsistent');
      if (held === null || typeof held !== 'object' || Array.isArray(held)) throw inconsistent();
      const named = new Set(rows.filter(holds).map((row) => row.id));
      for (const [rowId, raw] of Object.entries(held)) {
        const parsed = parseAgentCall(raw);
        if (!named.has(rowId) || !parsed.ok) throw inconsistent();
        calls.set(rowId, parsed.identity!);
      }
      if (calls.size === 0) throw inconsistent();
      return calls;
    },
  };
}

const moves = callsBeside('moveCalls', (row) => row.kind === 'seek');
const declines = callsBeside('declinedCalls', (row) => row.kind === 'refused' && row.code === 'declined');

/** Start keeping a journal's move identities (empty for a new history; the checked part for a restored one). */
export const keepMoveCalls = moves.keep;
/** Keep the identity of the call that made the move recorded as `rowId`. */
export const rememberMoveCall = moves.remember;
/** The checkpoint part: present only when at least one move has an identity. */
export const moveCallsPart = moves.part;
/** The part a checkpoint holds, checked: an object of one or more identities, each on a seek row the checkpoint holds. */
export const restoreMoveCalls = moves.restore;

/** The same four, for the call an act someone declined was asked in. */
export const keepDeclinedCalls = declines.keep;
export const rememberDeclinedCall = declines.remember;
export const declinedCallsPart = declines.part;
export const restoreDeclinedCalls = declines.restore;
