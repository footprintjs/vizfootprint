import type { Actor } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { parseAgentCall } from '../../../log/agentCall.js';
import { seekMove } from '../../orderedHistory/pathOrigin/move.js';
import type { SeekResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { seekTo } from './move.js';
import { lifecycleGap } from './paths.js';

// ── time travel: cursor / seek / branch-on-act (R8, Phase A) ─────────────────
export function cursor(session: LiveSession): string | null {
  return session._cursor;
}

export function seek(session: LiveSession, commitId: string, actor?: Actor, opts: { readonly agentCall?: AgentCallIdentity } = {}): SeekResult {
  const identity = parseAgentCall(opts.agentCall, { optional: true });
  if (!identity.ok) return lifecycleGap(session, 'seek', identity.detail, commitId, actor);
  const result = seekMove(session, session.refs, session._cursor, commitId, actor, id => seekTo(session, id), identity.identity);
  return result.ok ? result : lifecycleGap(session, 'seek', `no commit "${commitId}" to seek to`, commitId, actor);
}
