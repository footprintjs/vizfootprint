import type { Cause } from '../../cause/index.js';
import { guardNativeAppend, type NativeAppendGuard } from '../../log/appendGuard.js';
import type { AgentCallIdentity, Approval, CommitInput } from '../../log/log.js';
import type { InteractionSession } from '../contract.js';

export interface AttachedTip {
  readonly ref: string;
  readonly commitId: string;
}

const nativeSessions = new WeakMap<InteractionSession, {
  readTip: () => AttachedTip | undefined;
  dispatch: InteractionSession['dispatch'];
}>();
const writes = new WeakMap<Cause, { session: InteractionSession; guard: NativeAppendGuard }>();

export function registerPointSession(session: InteractionSession, readTip: () => AttachedTip | undefined): void {
  nativeSessions.set(session, { readTip, dispatch: session.dispatch.bind(session) });
}

export function readPointTip(session: InteractionSession): AttachedTip | undefined {
  return nativeSessions.get(session)?.readTip();
}

type Point = { readonly viewId: string; readonly field: string; readonly value: string | number | boolean; readonly asOf: string };

/** Land the approved point: the commit records the call it was asked in and who approved it, as this door's host stated. */
export async function dispatchApprovedPoint(session: InteractionSession, point: Point, agentCall: AgentCallIdentity, approval: Approval, guard: NativeAppendGuard) {
  const native = nativeSessions.get(session);
  if (!native) throw new Error('The native point session is unavailable.');
  const cause = Object.freeze({ requestedBy: 'agent', computedBy: 'agent' } as const);
  writes.set(cause, { session, guard });
  try {
    return await native.dispatch({ verb: 'select', ...point, cause }, { as: 'agent', agentCall, approval });
  } finally {
    writes.delete(cause);
  }
}

export function bindPointAppend(session: InteractionSession, cause: Cause, input: CommitInput): CommitInput {
  const invocation = writes.get(cause);
  if (invocation?.session !== session) return input;
  writes.delete(cause);
  return guardNativeAppend(input, invocation.guard);
}
