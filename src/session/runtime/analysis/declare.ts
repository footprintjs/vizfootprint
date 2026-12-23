import { parseAgentCall } from '../../../log/agentCall.js';
import type { Approved } from '../../approvedAct.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { AnalysisCommit, DeclareAnalysisOptions } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { isAgentAct, otherAct, agentAct } from './authority.js';

export async function declareAnalysis(session: LiveSession, id: string, opts: DeclareAnalysisOptions = {}): Promise<AnalysisCommit> {
  return declareWith(session, id, opts, undefined, false);
}

/**
 * `declareAnalysis`, with the module `dispatch` already built from the act's
 * `def` (`built`), so a declaration that came through `dispatch` is built
 * once, whether a library door vouched that it fixed the act's rows
 * (`../../names/hostDoor.ts` — never a caller's option), and the module of the
 * step the act carries to this path (`./carriedStep.ts`).
 */
export function declareWith(session: LiveSession, id: string, opts: DeclareAnalysisOptions, built: RegisteredAnalysis | undefined, rowsFixedByHostDoor: boolean, approved?: Approved, carried?: RegisteredAnalysis): Promise<AnalysisCommit> {
  return withPublication(session, 'declareAnalysis', async (publication): Promise<AnalysisCommit> => {
    const identity = parseAgentCall(opts.agentCall, { optional: true });
    if (!identity.ok) {
      const slotKind = opts.def !== null && typeof opts.def === 'object' && 'kind' in opts.def ? opts.def.kind : undefined;
      const kind = session.analysis(id)?.kind ?? (slotKind === 'test' || slotKind === 'transform' ? slotKind : 'unknown');
      return { analysisId: id, kind, result: { ok: false, reason: 'guard-failed', detail: identity.detail }, gap: session.gapLedger.file('guard-failed', 'declareAnalysis', identity.detail, id) };
    }
    const agentCall = identity.identity;
    // THE ACTOR DECIDES THE PATH. An act no agent made is performed exactly as
    // it always was; an agent's act is judged by the name rule (`../../names/`)
    return isAgentAct(session, opts)
      ? agentAct(session, id, opts, agentCall, approved, publication, built, rowsFixedByHostDoor, carried)
      : otherAct(session, id, opts, agentCall, approved, publication, built, carried);
  });
}
