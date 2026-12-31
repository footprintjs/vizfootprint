import { changed } from '../../../def/changeSignal.js';
import type { CommitRecord } from '../../../log/index.js';
import { registerAnalysisSlot } from '../../../def/register.js';
import type { AnalysisSlot, RegisteredAnalysis } from '../../../def/types.js';
import { declarerSaidBy } from '../../names/declarer.js';
import { analysisActOf } from '../../namespaces.js';
import type { AnalysisDeclarer } from '../../types.js';
import type { LiveSession } from '../state.js';
import { builtinContext } from './context.js';
import { sameDeclaration } from './declaration.js';

export function registerAnalysis(session: LiveSession, id: string, slot: AnalysisSlot): void {
  session.localAnalyses.set(id, registerAnalysisSlot(id, slot, builtinContext(session)));
  // until an act's commit lands for it, the declaration in force is nobody's act
  session.localDeclaredBy.set(id, null);
  changed(session);
}

/** Is the declaration in force under `id` one an act brought and has not landed (no commit, and not the host's own)? */
export function declaredByUnlandedAct(session: LiveSession, id: string): boolean {
  return session.localDeclaredBy.get(id) === null && session.broughtBy.get(id)?.module === session.localAnalyses.get(id);
}

/**
 * Is a commit landing now, of an act that ran `ran`, the first that carries the record in force? Yes when that
 * record is one an act brought and has not landed, and the commit carries that very record — a plain run of it or
 * the same record brought again, by anyone. A replay never sees the unlanded act, so the log knows the declaration
 * by this commit, and where an agent ran it the commit says whose it is. A commit carrying another record does not.
 */
export function firstToCarry(session: LiveSession, id: string, ran: RegisteredAnalysis | undefined): boolean {
  return ran !== undefined && declaredByUnlandedAct(session, id) && sameDeclaration(session, id, ran);
}

/** Who declared what an act brought, as the commit that landed it says: the actor it names, else its own. */
export const declarerOnCommit = ({ id, value, cause }: CommitRecord): AnalysisDeclarer => declarerSaidBy(id, analysisActOf(value)?.declaredBy ?? cause.requestedBy);

/**
 * What was declared last under `id`, by who declared it (`undefined` where nobody can tell); nothing where nothing was. It need
 * not be here: a replayed log may have run code there that this session was not given, and the id is still its declarer's.
 */
export function declaredLast(session: LiveSession, id: string): { readonly declarer: AnalysisDeclarer | undefined } | undefined {
  const commitId = session.localDeclaredBy.get(id);
  if (commitId != null) return { declarer: session.stepDeclaredBy.get(commitId) };
  if (session.localAnalyses.has(id)) {
    const brought = session.broughtBy.get(id);
    return { declarer: brought !== undefined && brought.module === session.localAnalyses.get(id) ? { by: 'unlanded', actor: brought.actor, ended: brought.ended } : { by: 'host' } };
  }
  return session.runtime.analyses.has(id) ? { declarer: { by: 'definition' } } : undefined;
}

/** Who declared what is in force under `id`. */
export const analysisDeclaredBy = (session: LiveSession, id: string): AnalysisDeclarer | undefined => (hasAnalysis(session, id) ? declaredLast(session, id)!.declarer : undefined);

export function hasAnalysis(session: LiveSession, id: string): boolean {
  return session.localAnalyses.has(id) || session.runtime.analyses.has(id);
}

export function analysisIds(session: LiveSession): string[] {
  return [...new Set([...session.runtime.analyses.keys(), ...session.localAnalyses.keys()])];
}

export function analysis(session: LiveSession, id: string): RegisteredAnalysis | undefined {
  return session.localAnalyses.get(id) ?? session.runtime.analyses.get(id);
}
