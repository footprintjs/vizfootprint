/**
 * PREPARE, THEN LAND. A call is read first (`prepare`: nothing lands) and
 * landed second (`land`). `call` is the two in a row, so there is one route.
 * Between the two, `prepare` alone asks the session whether it would refuse the
 * call as things stand (`./judged.ts`).
 *
 * A HOST THAT HOLDS A CALL has three more doors on it, and a model has none of
 * them: nothing here is read from a tool's arguments.
 * - `land({ approval })` states who approved the call. The approval rides
 *   beside the act to the session (`../session/approvedAct.ts`), which records
 *   it on every commit the call lands and lands the call only where it stood
 *   at prepare.
 * - `stale()` says whether the call would now land elsewhere, or do something
 *   else than when it was read.
 * - `decline(...)` records that someone said no: one gap and its `refused`
 *   act, through the session's own refusal path, and no commit.
 *
 * Every call that lands a commit has a place for both (`Held.asked`): one
 * dispatch act, a group of them, a chart proposal, an adopted path. A call
 * that lands none answers `NOTHING_TO_APPROVE` to both, in words, and records
 * nothing. A call is landed once. It can be declined until something of it
 * landed: a land the session refused whole leaves it open to a decline.
 */
import type { Actor } from '../cause/index.js';
import type { AgentCallIdentity } from '../log/index.js';
import { parseApproval, type Approval } from '../log/approval.js';
import { actTarget, commitFree, declineAct, declinedCall, declinedDetail, readDecline, type DeclineOwner } from '../session/approvedAct.js';
import type { DispatchAction, GapOp, InteractionSession } from '../session/index.js';
import { showAnalysis, type ShownAnalysisOwner } from '../session/shownAnalysis.js';
import { showPath, type ShownPathOwner } from '../session/shownPath.js';
import { positionOf } from './gestures/position.js';
import { heldCopy } from './heldCopy.js';
import type { VizHeldRefusal, VizLooksAt, VizPrepared, VizShowing, VizToolResult } from './port.js';

/** A call the port refuses before anything lands. */
export const refusedCall = (result: VizToolResult): VizPrepared => Object.freeze({ status: 'refused', result });

/** What a prepared call holds of the moment it was read, for the host's doors on it. */
export interface Held {
  readonly session: InteractionSession;
  /** Where the session stood when the call was read (`./gestures/position.ts`). */
  readonly at: string;
  /** For a relative call, one that runs an analysis by its name, or one that adopts a path by its name: whether it would now do something else at the same position. */
  readonly changed?: () => boolean;
  /** Present only for a call that lands a commit: who asked, in which call, and what a decline of it is filed under. */
  readonly asked?: Asked;
  /** For a call with no `asked`: why it lands no commit, when there is more to say than that. */
  readonly nothing?: string;
}

/** A call that lands a commit, as a decline records it. */
export interface Asked {
  readonly by: Actor;
  readonly agentCall?: AgentCallIdentity;
  /** The gap's `op` and `target`: the act's own, or the session door's (`proposeChart`, `adoptPath`). */
  readonly op: GapOp;
  readonly target?: string;
  /** For a call that is not one act: the tool and its steps, in the gap's words (`declinedCall`). */
  readonly what?: string;
}

/** Hold the moment a call is read: where the session stands now. */
export const heldAt = (session: InteractionSession, place: Pick<Held, 'asked' | 'nothing'> = {}): Held => ({ session, at: positionOf(session), ...place });

/** For a call of one act: holds the analysis that it runs by its name, as it stands now, when the call is read (`../session/shownAnalysis.ts`). */
export function analysisAt(session: InteractionSession, act: DispatchAction): Pick<Held, 'changed'> {
  // a session the library did not build has no such door, and its calls are not held for a yes
  const changed = showAnalysis in session ? (session as InteractionSession & ShownAnalysisOwner)[showAnalysis](act) : undefined;
  return changed === undefined ? {} : { changed };
}

/** For a call that adopts a path: holds the steps that the path has now, when the call is read (`../session/shownPath.ts`). */
export function pathAt(session: InteractionSession, name: string): Pick<Held, 'changed'> {
  return showPath in session ? { changed: (session as InteractionSession & ShownPathOwner)[showPath](name) } : {};
}

/**
 * The place a call of dispatch acts has for a yes or a no. None when it sends no act, or an act that can land no
 * commit (`commitFree`: a fork, a bookmark, a navigate to a view). `steps` names the tool for a call that sends
 * a list of acts (a gesture tool), so a decline says what was declined; one dispatch names its own act.
 */
export function askedActs(by: Actor, agentCall: AgentCallIdentity | undefined, acts: readonly DispatchAction[], steps?: string): Pick<Held, 'asked' | 'nothing'> {
  const first = acts[0];
  if (first === undefined) return {};
  const free = acts.map(commitFree).find((what) => what !== undefined);
  if (free !== undefined) return { nothing: `${free} lands no commit` };
  // a call of several acts is declined once: under its first act's verb, and under a target only when all name one
  const target = new Set(acts.map(actTarget)).size === 1 ? actTarget(first) : undefined;
  return {
    asked: {
      by,
      ...(agentCall !== undefined ? { agentCall } : {}),
      op: first.verb,
      ...(target !== undefined ? { target } : {}),
      ...(steps !== undefined ? { what: declinedCall(steps, acts.length) } : {}),
    },
  };
}

const refusal = (reason: 'PAYLOAD_INVALID' | 'NOTHING_TO_APPROVE' | 'ALREADY_LANDED', detail: string): VizHeldRefusal => Object.freeze({ ok: false, reason, detail });

/** Why a held call has no place for an approval or a decline, in words; `undefined` when it has one. */
function nothingToApprove(tool: string, held: Held): string | undefined {
  // a session the library did not build has no door to record a decline, so its calls are not held for a yes or a no
  if (held.asked !== undefined && declineAct in held.session) return undefined;
  const why = held.asked !== undefined ? 'this session is not one the library built' : held.nothing ?? `this call (${tool}) lands no commit`;
  return `nothing to approve: an approval or a decline is recorded for a call that lands a commit, and ${why} — land it with no approval`;
}

const some = (list: unknown): boolean => Array.isArray(list) && list.length > 0;

/**
 * Whether a land's answer says nothing of the call landed. A refusal that names no step of its own as landed (a
 * gesture tool lists them as `cleared` or `landed`, beside a refusal too), or an adopt none of whose steps landed a
 * commit: one that ran here and landed nothing is `applied` too. Such a call can still be declined.
 */
const landedNothing = (answer: VizToolResult): boolean => {
  if (answer['ok'] === false) return !some(answer['cleared']) && !some(answer['landed']);
  const steps = answer['steps'];
  return Array.isArray(steps) && steps.every((step: { landedAs?: string }) => step.landedAs === undefined);
};

/** What became of a land: not answered yet, answered with something landed or with nothing, or failed with an error. */
type Outcome = 'pending' | 'something' | 'nothing' | 'failed';

const NOT_DECLINABLE: Readonly<Record<Exclude<Outcome, 'nothing'>, string>> = {
  something: 'this call was landed before, so it cannot be declined: its answer is the one `land` gave, and nothing was recorded',
  pending: 'this call is being landed and has not answered yet, so it cannot be declined now: nothing was recorded — ask again once `land` has answered',
  failed: 'the land of this call failed with an error, so what it landed is not known and it cannot be declined: nothing was recorded',
};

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

/**
 * What a host stated at `land`, read once as plain data: the approval, or the refusal `land` answers when it cannot
 * be read (`PAYLOAD_INVALID`, nothing done, the call still open). The one reader. The port's own `land` asks it, and
 * so does a port that lands for it after showing the call (`vizfootprint/ui/pointer` · `onScreen`), so a statement
 * that cannot be read is refused in the same words before anything is shown or landed.
 */
export function readLandOptions(options: unknown): { readonly ok: true; readonly approval: Approval | undefined } | { readonly ok: false; readonly refusal: VizHeldRefusal } {
  const stated = statedApproval(options);
  return stated.ok ? { ok: true, approval: stated.approval } : { ok: false, refusal: refusal('PAYLOAD_INVALID', stated.detail) };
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
 *
 * `ALREADY_LANDED` is answered only when something of the call landed, or
 * may have (its land has not answered, or failed with an error).
 */
export function readyCall(tool: string, perform: (approval?: Approval) => VizToolResult | Promise<VizToolResult>, held: Held, act?: DispatchAction, shows?: readonly VizShowing[], looksAt?: VizLooksAt): VizPrepared {
  let landed: { readonly answer: Promise<VizToolResult>; readonly approval: Approval | undefined; outcome: Outcome } | undefined;
  let declined: VizToolResult | undefined;
  const nothing = nothingToApprove(tool, held);
  return Object.freeze({
    status: 'ready',
    tool,
    // whether the call lands a commit (`held.asked`), so a person's yes or no is about something; on a session the
    // library did not build the two doors still answer NOTHING_TO_APPROVE, but the call lands all the same
    approvable: held.asked !== undefined,
    ...(act !== undefined ? { act: heldCopy(act, true) } : {}),
    // `act` and `shows` are never set together: a tool that lands one dispatch says so with `act`
    ...(act === undefined && shows !== undefined ? { shows: heldCopy(shows, true) } : {}),
    // a look at a whole view or column points at no act and no mark: it is set alone
    ...(act === undefined && shows === undefined && looksAt !== undefined ? { looksAt: heldCopy(looksAt, true) } : {}),
    land: (options?: unknown) => {
      const stated = readLandOptions(options);
      if (!stated.ok) return Promise.resolve(stated.refusal);
      const approval = stated.approval;
      // an approval is never dropped without a word: a call with no place for one says so, and lands nothing
      if (approval !== undefined && nothing !== undefined) return Promise.resolve(refusal('NOTHING_TO_APPROVE', nothing));
      if (declined !== undefined) return Promise.resolve(declined);
      if (landed !== undefined) {
        // a land that landed nothing answers its refusal again: it says nothing was done, so no approval is taken as recorded
        if (approval === undefined || sameApproval(approval, landed.approval) || landed.outcome === 'nothing') return landed.answer;
        return Promise.resolve(refusal('ALREADY_LANDED', 'the land of this call was started before, without this approval: the approval is recorded nowhere, and the call was not landed again'));
      }
      // an async step, so a throw in `perform` is a rejection, as it was from `call`; it runs at once, up to its first await
      const settling = { approval, answer: (async () => perform(approval))(), outcome: 'pending' as Outcome };
      landed = settling;
      settling.answer.then(
        (answer) => { settling.outcome = landedNothing(answer) ? 'nothing' : 'something'; },
        () => { settling.outcome = 'failed'; },
      );
      return landed.answer;
    },
    stale: () => positionOf(held.session) !== held.at || held.changed?.() === true,
    decline: (options: unknown) => {
      if (declined !== undefined) return declined;
      const stated = readDecline(options);
      if (!stated.ok) return refusal('PAYLOAD_INVALID', stated.detail);
      if (nothing !== undefined) return refusal('NOTHING_TO_APPROVE', nothing);
      // a land the session refused whole landed nothing of this call: the no is still to be recorded
      if (landed !== undefined && landed.outcome !== 'nothing') return refusal('ALREADY_LANDED', NOT_DECLINABLE[landed.outcome]);
      const { by, reason } = stated.decline;
      const { by: asked, ...call } = held.asked!;
      (held.session as InteractionSession & DeclineOwner)[declineAct]({ ...call, asked, ...stated.decline });
      // the host's label for whoever declined stays on the session's gap row: the answer is what a model may be handed
      declined = Object.freeze({ ok: false, reason: 'DECLINED', detail: declinedDetail({ by, reason, what: call.what }), declined: Object.freeze({ by, ...(reason !== undefined ? { reason } : {}) }) } satisfies VizHeldRefusal);
      return declined;
    },
  });
}

/** The result of a prepared call: its `land`, or its refusal. */
export function landPrepared(prepared: VizPrepared): Promise<VizToolResult> | VizToolResult {
  return prepared.status === 'ready' ? prepared.land() : prepared.result;
}
