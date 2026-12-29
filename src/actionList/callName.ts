/** A NAME FOR A CALL THAT CAME WITHOUT ONE, so that what it lands is known as its own. */
import type { AgentCallIdentity } from '../log/index.js';
import type { InteractionSession } from '../session/index.js';

const made = new WeakMap<InteractionSession, number>();

/**
 * It says how long the log was and counts on, so a session gives no name twice, and none that stands in the saved log it was
 * opened with. Only a call that was held before that log was opened can have one that stands there too.
 */
function newName(session: InteractionSession): string {
  const count = (made.get(session) ?? 0) + 1;
  made.set(session, count);
  return `unnamed-${session.commits('anywhere').length}-${count}`;
}

export const identityOf = (session: InteractionSession, call?: string, run?: string): AgentCallIdentity => ({ toolCallId: call || newName(session), ...(run && { runId: run }) });
