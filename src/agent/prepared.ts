/**
 * PREPARE, THEN LAND. A call is read first (`prepare`: nothing lands) and
 * landed second (`land`). `call` is the two in a row, so there is one route.
 *
 * A HOST THAT HOLDS A CALL has three more doors on it, and a model has none of
 * them: nothing here is read from a tool's arguments.
 * - `land({ approval })` states who approved the call. The approval rides
 *   beside the act to the session (`../session/approvedAct.ts`), which records
 *   it on every commit the call lands and lands the call only where it stood
 *   at prepare.
 * - `stale()` says whether the session still stands there.
 * - `decline(...)` records that someone said no: one gap and its `refused`
 *   act, through the session's own refusal path, and no commit.
 *
 * Only a call that lands a commit through the act door has a place for either
 * (`Held.asked`): for any other, both answer `NOTHING_TO_APPROVE` in words and
 * record nothing. A call is settled once: by its first `land` or by its
 * decline, whichever came first.
 */
import type { Actor } from '../cause/index.js';
import type { AgentCallIdentity } from '../log/index.js';
import { parseApproval, type Approval } from '../log/approval.js';
import { actTarget, commitFree, declineAct, declinedDetail, readDecline, type DeclineOwner } from '../session/approvedAct.js';
import type { DispatchAction, InteractionSession } from '../session/index.js';
import { positionOf } from './gestures/position.js';
import { heldCopy } from './heldCopy.js';
import type { VizHeldRefusal, VizPrepared, VizShowing, VizToolResult } from './port.js';

/** A call the port refuses before anything lands. */
export const refusedCall = (result: VizToolResult): VizPrepared => Object.freeze({ status: 'refused', result });

/** What a prepared call holds of the moment it was read, for the host's doors on it. */
export interface Held {
  readonly session: InteractionSession;
  /** Where the session stood when the call was read (`./gestures/position.ts`). */
  readonly at: string;
  /** For a relative call: whether it would now do something else at the same position. */
  readonly changed?: () => boolean;
  /**
   * Present only for a call that lands through the act door: who asked, in which call, and the acts it lands.
   * A call with none, or with an act that can land no commit, has nothing to approve or to decline.
   */
  readonly asked?: {
    readonly by: Actor;
    readonly agentCall?: AgentCallIdentity;
    readonly acts: readonly DispatchAction[];
  };
}

/** Hold the moment a call is read: where the session stands now. */
export const heldAt = (session: InteractionSession, asked?: Held['asked']): Held => ({ session, at: positionOf(session), ...(asked !== undefined ? { asked } : {}) });

const refusal = (reason: 'PAYLOAD_INVALID' | 'NOTHING_TO_APPROVE' | 'ALREADY_LANDED', detail: string): VizHeldRefusal => Object.freeze({ ok: false, reason, detail });

/** Why a held call has no place for an approval or a decline, in words; `undefined` when it has one. */
function nothingToApprove(tool: string, held: Held): string | undefined {
  const acts = held.asked?.acts ?? [];
  const free = acts.map(commitFree).find((what) => what !== undefined);
  // a session the library did not build has no door to record a decline, so its calls are not held for a yes or a no
  if (acts.length > 0 && free === undefined && declineAct in held.session) return undefined;
  const why = acts.length === 0 ? `this call (${tool}) lands no commit through the act door`
    : free !== undefined ? `${free} lands no commit`
      : 'this session is not one the library built';
  return `nothing to approve: an approval or a decline is recorded for a call that lands a commit through the act door, and ${why} — land it with no approval`;
}

/** Read `land`'s options: only an own `approval` is looked at, so anything else handed to `land` lands as `land()` does. */
function statedApproval(options: unknown): ReturnType<typeof parseApproval> {
  if (options === null || (typeof options !== 'object' && typeof options !== 'function')) return { ok: true, approval: undefined };
  let property: PropertyDescriptor | undefined;
  try {
    property = Object.getOwnPropertyDescriptor(options, 'approval');
  } catch {
    return { ok: false, detail: 'the options of land could not be read as plain data' };
  }
  if (property === undefined) return { ok: true, approval: undefined };
  if (!('value' in property)) return { ok: false, detail: 'approval must be plain data, not a getter' };
  return parseApproval(property.value, { optional: true });
}

const sameApproval = (a: Approval, b: Approval | undefined): boolean => b !== undefined && a.by === b.by && a.approver === b.approver;

/**
 * A call the port could read. `land` runs `perform` once: a second `land`
 * answers the first one's promise. The `act` handed out is a deeply frozen
 * copy (`heldCopy`); `perform` lands the port's own act, built from what
 * `prepare` held, so nothing a host does to either changes what lands.
 * `perform` is handed the approval the host stated, already read as plain
 * data, only for a call that has a place for one. The prepared object is
 * frozen too.
 */
export function readyCall(tool: string, perform: (approval?: Approval) => VizToolResult | Promise<VizToolResult>, held: Held, act?: DispatchAction, shows?: readonly VizShowing[]): VizPrepared {
  let landed: { readonly answer: Promise<VizToolResult>; readonly approval: Approval | undefined } | undefined;
  let declined: VizToolResult | undefined;
  const nothing = nothingToApprove(tool, held);
  return Object.freeze({
    status: 'ready',
    tool,
    ...(act !== undefined ? { act: heldCopy(act, true) } : {}),
    // `act` and `shows` are never set together: a tool that lands one dispatch says so with `act`
    ...(act === undefined && shows !== undefined ? { shows: heldCopy(shows, true) } : {}),
    land: (options?: unknown) => {
      const stated = statedApproval(options);
      if (!stated.ok) return Promise.resolve(refusal('PAYLOAD_INVALID', stated.detail));
      const approval = stated.approval;
      // an approval is never dropped without a word: a call with no place for one says so, and lands nothing
      if (approval !== undefined && nothing !== undefined) return Promise.resolve(refusal('NOTHING_TO_APPROVE', nothing));
      if (declined !== undefined) return Promise.resolve(declined);
      if (landed !== undefined) {
        if (approval === undefined || sameApproval(approval, landed.approval)) return landed.answer;
        return Promise.resolve(refusal('ALREADY_LANDED', 'this call was landed before, without this approval: the approval is recorded nowhere, and nothing landed again'));
      }
      // an async step, so a throw in `perform` is a rejection, as it was from `call`; it runs at once, up to its first await
      landed = { approval, answer: (async () => perform(approval))() };
      return landed.answer;
    },
    stale: () => positionOf(held.session) !== held.at || held.changed?.() === true,
    decline: (options: unknown) => {
      if (declined !== undefined) return declined;
      const stated = readDecline(options);
      if (!stated.ok) return refusal('PAYLOAD_INVALID', stated.detail);
      if (nothing !== undefined) return refusal('NOTHING_TO_APPROVE', nothing);
      if (landed !== undefined) return refusal('ALREADY_LANDED', 'this call was landed before, so it cannot be declined: its answer is the one `land` gave, and nothing was recorded');
      const { by, reason } = stated.decline;
      const { acts, agentCall } = held.asked!;
      const targets = new Set(acts.map(actTarget));
      const target = targets.size === 1 ? actTarget(acts[0]!) : undefined;
      (held.session as InteractionSession & DeclineOwner)[declineAct]({
        // a call of several acts is declined once: under its first act's verb, and under a target only when all name one
        op: acts[0]!.verb,
        ...(target !== undefined ? { target } : {}),
        asked: held.asked!.by,
        ...stated.decline,
        ...(agentCall !== undefined ? { agentCall } : {}),
      });
      // the host's label for whoever declined stays on the session's gap row: the answer is what a model may be handed
      declined = Object.freeze({ ok: false, reason: 'DECLINED', detail: declinedDetail({ by, reason }), declined: Object.freeze({ by, ...(reason !== undefined ? { reason } : {}) }) } satisfies VizHeldRefusal);
      return declined;
    },
  });
}

/** The result of a prepared call: its `land`, or its refusal. */
export function landPrepared(prepared: VizPrepared): Promise<VizToolResult> | VizToolResult {
  return prepared.status === 'ready' ? prepared.land() : prepared.result;
}
