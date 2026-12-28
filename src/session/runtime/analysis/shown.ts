import { sameCode } from '../../../def/register.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { isAgentDeclarer } from '../../names/rule.js';
import type { IsReplaced } from '../../shownAnalysis.js';
import type { AdoptStep, DispatchAction } from '../../types.js';
import type { LiveSession } from '../state.js';
import { sameDeclaration } from './declaration.js';

/**
 * Whether another analysis stands under this name than the one that was shown. The same record, or the very same module,
 * registered again is what was shown. Code made anew is not known to be (`../../../def/register.ts`).
 */
function isAnother(session: LiveSession, id: string, shown: RegisteredAnalysis | undefined): boolean {
  const now = session.analysis(id);
  return now !== shown && !(shown && (sameDeclaration(session, id, shown) || sameCode(shown, now!)));
}

/** Holds what stands under the name that an act runs. */
export function showAnalysisOf(session: LiveSession, action: DispatchAction): IsReplaced | undefined {
  if (action.verb !== 'analyze' || action.def !== undefined) return undefined; // what an act brings itself is shown with it
  const { analysisId } = action;
  const shown = session.analysis(analysisId);
  return () => isAnother(session, analysisId, shown);
}

/** Whether one of these steps landed the commit that a declaration goes back to now. */
function isDeclaredByOneOf(session: LiveSession, id: string, steps: readonly AdoptStep[]): boolean {
  const declarer = session.analysisDeclaredBy(id)!;
  return declarer.by === 'act' && steps.some(({ landedAs }) => landedAs === declarer.commitId);
}

/**
 * Holds every declaration in force, and which of them are an agent's: what an agent may land is judged by both. A name is
 * never given up, so what is new or another one is all there is to find. `own` is what the adopt that asks has done so far.
 * That is no news: a declaration whose own act did not land goes back to the first commit that runs it, and that can be one of these.
 */
export function showDeclarationsOf(session: LiveSession, own: readonly AdoptStep[] = []): IsReplaced {
  const isAgents = (id: string): boolean => isAgentDeclarer(session.analysisDeclaredBy(id));
  const shown = new Map(session.analysisIds().map((id) => [id, { analysis: session.analysis(id), isAgents: isAgents(id) }]));
  return () => session.analysisIds().some((id) =>
    isAnother(session, id, shown.get(id)?.analysis) || (isAgents(id) !== shown.get(id)?.isAgents && !isDeclaredByOneOf(session, id, own)));
}
