import { sameCode } from '../../../def/register.js';
import type { IsReplaced } from '../../shownAnalysis.js';
import type { DispatchAction } from '../../types.js';
import type { LiveSession } from '../state.js';
import { sameDeclaration } from './declaration.js';

/**
 * Holds what stands under the name that an act runs. The same record, or the very same module, registered again is what
 * was shown. Code made anew is not known to be (`../../../def/register.ts`), and neither is a raw def that is registered again.
 */
export function showAnalysisOf(session: LiveSession, action: DispatchAction): IsReplaced | undefined {
  if (action.verb !== 'analyze' || action.def !== undefined) return undefined; // what an act brings itself is shown with it
  const { analysisId } = action;
  const shown = session.analysis(analysisId);
  return () => {
    const now = session.analysis(analysisId);
    return now !== shown && !(shown && (sameDeclaration(session, analysisId, shown) || sameCode(shown, now!)));
  };
}
