import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import type { Approved } from '../../approvedAct.js';
import { LAYOUT_VIEW_PREFIX } from '../../../branches/index.js';
import type { DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { holdsView } from '../read/views.js';
import { missingView, reject } from '../changes/refusal.js';
import { doLayoutNote } from './land.js';

export function doNavigate(session: LiveSession,
  viewId: string,
  field: string | undefined,
  value: string | undefined,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): DispatchResult {
  // LY-1: the `layout:${scope}` synthetic identity LANDS a fold-carried
  // commit (see LAYOUT_SOURCE_META); every other navigate stays commit-free.
  if (viewId.startsWith(LAYOUT_VIEW_PREFIX)) {
    return doLayoutNote(session, viewId, field, value, cause, as, intent, correlationId, agentCall, approved);
  }
  if (!holdsView(session, viewId)) {
    return reject(session, 'navigate', intent, missingView(session, 'navigate', viewId), as);
  }
  // A declared-view navigate (pan/zoom) is the RP-1 contract: recorded as the
  // verb itself, deliberately NO commit — `field`/`value`, if sent, are ignored.
  session._currentView = viewId;
  return { ok: true, verb: 'navigate', intent, navigatedTo: viewId };
}
