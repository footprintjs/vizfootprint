/**
 * NOBODY IS ASKED IN VAIN. A person who is asked for a yes gives it to an act that can land as things stand. So
 * `prepare` first asks the session whether it would refuse the call now, by the very door that would land it
 * (`../session/refusalNow.ts`). If it would, that refusal is the answer (`status: 'refused'`), recorded as the one of
 * a land is, and there is nothing left to say yes to.
 *
 * Asked only of a call that a person may be asked about (`Held.asked`), and only by `prepare`: `call` lands at once,
 * so its land is judged there, once. What only a run can show is still judged at the land.
 */
import type { Approval } from '../log/approval.js';
import type { DispatchAction, InteractionSession } from '../session/index.js';
import { refusalNow, type RefusalNowOwner } from '../session/refusalNow.js';
import type { VizPrepared, VizToolResult } from './port.js';
import { readyCall, refusedCall, type Held } from './prepared.js';

/** What a call asks of a session, answered in the port's words. It uses the session it is handed, and no other. */
export type AsksOf = (session: InteractionSession, approval: Approval | undefined) => VizToolResult | Promise<VizToolResult>;

interface LandingCall {
  readonly tool: string;
  readonly held: Held;
  readonly asks: AsksOf;
  readonly act?: DispatchAction;
  /** The port's own word before the session is asked: an answer stops the land. Not part of what is judged, as only a stated yes settles it. */
  readonly first?: (approval: Approval | undefined) => VizToolResult | undefined;
}

const landing = new WeakMap<VizPrepared, LandingCall>();
/** The yes that a person would give. It is judged with, and recorded nowhere. */
const A_YES: Approval = Object.freeze({ by: 'user' });

/** A ready call that asks the session to land something: its land asks it, and `judged` can ask it before. */
export function landingCall(call: LandingCall): VizPrepared {
  const { tool, held, asks, act, first } = call;
  const ready = readyCall(tool, (approval) => first?.(approval) ?? asks(held.session, approval), held, act);
  if (held.asked !== undefined && refusalNow in held.session) landing.set(ready, call);
  return ready;
}

/** `prepared`, or the refusal that the session gives it now. */
export async function judged(prepared: VizPrepared): Promise<VizPrepared> {
  const call = landing.get(prepared);
  if (call === undefined) return prepared;
  const refusal = await (call.held.session as InteractionSession & RefusalNowOwner)[refusalNow](async (session, withYes) => call.asks(session, withYes ? A_YES : undefined));
  return refusal === undefined ? prepared : refusedCall(refusal);
}
