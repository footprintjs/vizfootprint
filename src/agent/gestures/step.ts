/**
 * `step` — the back and forward buttons, and a move to one commit, as a tool.
 *
 * Which commit "back" and "forward" lead to is the session's one rule
 * (`stepBackTarget` / `stepForwardTarget`, `../../session/stepTargets.ts`),
 * read at prepare: the commit read there is the one `shows` names and the one
 * the land seeks, so what a host shows is what lands. The move is the
 * session's `seek`, with the call's identity, so a commit id nothing answers
 * to files the gap `seek` files today. Nothing to step to is a sentence, at
 * prepare: nothing is asked of the session and nothing is filed.
 *
 * "back" and "forward" are relative: they are landed only at the position
 * prepare read them at, and only when the same step resolved again at the land
 * leads to the same commit (`./position.ts`): the session's stamp names the
 * cursor, and what "forward" leads to can change while the cursor does not (a
 * person branches and seeks back). Otherwise nothing is sent
 * (`POSITION_MOVED`). `seek` is synchronous, so the check and the move are one.
 * A commit id is absolute and lands as `seek` does.
 */
import type { Actor } from '../../cause/index.js';
import type { AgentCallIdentity } from '../../log/index.js';
import { stepBackTarget, stepForwardTarget, type InteractionSession } from '../../session/index.js';
import type { VizPrepared } from '../port.js';
import { readyCall, refusedCall, type Held } from '../prepared.js';
import { gestureRefusal } from './names.js';
import { positionMoved, positionOf } from './position.js';

/** The steps that remain from a cursor: the commit a step back leads to, and the one a step forward leads to (null: none). */
function remaining(session: InteractionSession, cursor: string | null) {
  const records = session.log.records;
  return { back: stepBackTarget(records, cursor), forward: stepForwardTarget(records, cursor, session.head) };
}

const NO_STEP = {
  back: (cursor: string | null) => `there is no step back: ${cursor === null ? 'nothing has been done yet' : 'the cursor is at the first commit'}`,
  forward: (cursor: string | null) => `there is no step forward: ${cursor === null ? 'nothing has been done yet' : 'the cursor is at the last commit of its path'}`,
};

export function prepareStep(session: InteractionSession, source: Actor, args: Record<string, unknown>, agentCall: AgentCallIdentity | undefined): VizPrepared {
  const to = args['to'];
  if (typeof to !== 'string' || to.length === 0) {
    return refusedCall(gestureRefusal('PAYLOAD_INVALID', 'step requires to: "back", "forward", or the id of a commit'));
  }
  const cursor = session.cursor();
  const direction = to === 'back' || to === 'forward' ? to : 'to';
  const now = remaining(session, cursor);
  const target = direction === 'to' ? to : now[direction];
  if (target === null) {
    return refusedCall({ ok: false, reason: 'NO_STEP', detail: NO_STEP[direction as 'back' | 'forward'](cursor), cursor, ...now });
  }
  const at = positionOf(session);
  // a relative step is stale too when the same step from the same cursor now leads elsewhere
  const held: Held = { session, at, ...(direction !== 'to' ? { changed: () => remaining(session, session.cursor())[direction] !== target } : {}) };
  return readyCall('step', () => {
    if (direction !== 'to') {
      const now = positionOf(session);
      if (now !== at) return positionMoved(at, now, 1, 1);
      // the same cursor, and a step that now leads elsewhere: the record changed around it. The log only grows, so
      // a step that led to a commit at prepare leads to one now (a commit never loses its parent or its children)
      const again = remaining(session, session.cursor())[direction]!;
      if (again !== target) {
        return { ...positionMoved(at, now, 1, 1), detail: `the record changed since this call was prepared: a step ${direction} from here now leads to ${again}, not ${target}, so nothing was done — prepare the call again` };
      }
    }
    const sought = session.seek(target, source, agentCall !== undefined ? { agentCall } : {});
    if (!sought.ok) return { ok: false, gap: sought.gap };
    return { ok: true, cursor: sought.cursor, ...remaining(session, sought.cursor) };
  }, held, undefined, [{ kind: 'step', to: target, direction }]);
}
