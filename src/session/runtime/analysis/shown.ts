import { sameCode } from '../../../def/register.js';
import type { DispatchAction } from '../../types.js';
import type { LiveSession } from '../state.js';
import { sameDeclaration } from './declaration.js';

/** Whether another analysis stands under the name than when the act was shown. By the act itself: a copy of it was shown to nobody. */
const replaced = new WeakMap<DispatchAction, () => boolean>();

/** The same record, or the same code, registered again is no other analysis: a page may register its own on every draw. */
export function showAnalysisOf(session: LiveSession, action: DispatchAction): (() => boolean) | undefined {
  if (action.verb !== 'analyze' || action.def !== undefined) return undefined; // what an act brings itself is shown with it
  const { analysisId } = action;
  const shown = session.analysis(analysisId);
  const isReplaced = (): boolean => {
    const now = session.analysis(analysisId);
    return now !== shown && !(shown && (sameDeclaration(session, analysisId, shown) || sameCode(shown, now!)));
  };
  replaced.set(action, isReplaced);
  return isReplaced;
}

export const isReplacedSinceShown = (action: DispatchAction): boolean => replaced.get(action)?.() === true;
