import type { BranchRefs } from '../../../branches/refs.js';
import { detachEvent, switchEvent } from '../../../branches/switchEvent.js';
import type { Actor } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/agentCall.js';
import type { InteractionSession } from '../../session.js';
import { side } from '../recording.js';
import type { OriginPairs } from './pairs.js';
import { pathRecorder } from './state.js';

function move<T>(session: InteractionSession, before: string | null,
  write: (at?: string | null, pairs?: OriginPairs) => T): T {
  const recorder = pathRecorder(session);
  // An ordinary journal samples its cursor inside side(), at its released append point.
  return recorder ? recorder.move(pairs => write(before, pairs)) : write();
}

export function seekMove(session: InteractionSession, refs: BranchRefs, before: string | null, id: string, actor: Actor | undefined,
  place: (id: string) => void, agentCall?: AgentCallIdentity) {
  return move(session, before, (at, pairs) => {
    if (!session.log.records.some(record => record.id === id)) return { ok: false } as const;
    // the caller's identity rides the row only when given, so a move without one is stored as it always was
    const row = side(session, actor, { kind: 'seek', to: id, ...(agentCall !== undefined ? { agentCall } : {}) }, at);
    place(id);
    const event = refs[detachEvent](id);
    pairs?.bind(row, event, before);
    return { ok: true, cursor: id } as const;
  });
}

export function namedMove(session: InteractionSession, refs: BranchRefs, before: string | null, name: string, actor: Actor | undefined,
  place: (id: string) => void) {
  return move(session, before, (at, pairs) => {
    const result = refs[switchEvent](name);
    if (!result.ok) return result;
    const row = side(session, actor, { kind: 'switch-path', name, to: result.tip }, at);
    place(result.tip);
    pairs?.bind(row, result.event, before);
    return { ok: true, name, cursor: result.tip } as const;
  });
}
