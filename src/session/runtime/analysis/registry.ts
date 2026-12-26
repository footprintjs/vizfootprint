import { changed } from '../../../def/changeSignal.js';
import { recordById } from '../../../log/log.js';
import { kindsIn } from '../../../def/builtin/kinds/index.js';
import { registerAnalysisSlot } from '../../../def/register.js';
import type { AnalysisSlot, RegisteredAnalysis } from '../../../def/types.js';
import type { AnalysisDeclarer } from '../../types.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from './context.js';
import { sameDeclaration } from './declaration.js';

export function registerAnalysis(session: LiveSession, id: string, slot: AnalysisSlot): void {
  session.localAnalyses.set(id, registerAnalysisSlot(id, slot, builtinContext(session), kindsIn(session.runtime)));
  // until an act's commit lands for it, the declaration in force is nobody's act
  session.localDeclaredBy.set(id, null);
  changed(session);
}

/** Is the declaration in force under `id` one an act brought and has not landed (no commit, and not the host's own)? */
export function declaredByUnlandedAct(session: LiveSession, id: string): boolean {
  return session.localDeclaredBy.get(id) === null && session.broughtBy.get(id)?.module === session.localAnalyses.get(id);
}

/**
 * Is a commit landing now, of an act that ran `ran`, the first LANDED act that declares the record in force?
 * Yes when that record is one an act brought and has not landed, and the commit carries that very record —
 * a plain run of it or the same record brought again, by anyone. A replay never sees the unlanded act, so it
 * reads this commit back as the declarer; live answers the same. A commit carrying another record does not.
 */
export function firstLandedDeclarer(session: LiveSession, id: string, ran: RegisteredAnalysis | undefined): boolean {
  return ran !== undefined && declaredByUnlandedAct(session, id) && sameDeclaration(session, id, ran);
}

export function analysisDeclaredBy(session: LiveSession, id: string): AnalysisDeclarer | undefined {
  if (session.localAnalyses.has(id)) {
    const commitId = session.localDeclaredBy.get(id);
    const record = commitId == null ? undefined : recordById(session.log, commitId);
    if (record !== undefined) return { by: 'act', commitId: record.id, actor: record.cause.requestedBy };
    const brought = session.broughtBy.get(id);
    return brought !== undefined && brought.module === session.localAnalyses.get(id) ? { by: 'unlanded', actor: brought.actor, ended: brought.ended } : { by: 'host' };
  }
  return session.runtime.analyses.has(id) ? { by: 'definition' } : undefined;
}

export function hasAnalysis(session: LiveSession, id: string): boolean {
  return session.localAnalyses.has(id) || session.runtime.analyses.has(id);
}

export function analysisIds(session: LiveSession): string[] {
  return [...new Set([...session.runtime.analyses.keys(), ...session.localAnalyses.keys()])];
}

export function analysis(session: LiveSession, id: string): RegisteredAnalysis | undefined {
  return session.localAnalyses.get(id) ?? session.runtime.analyses.get(id);
}
