/**
 * WHICH STEPS AN ADOPT WAS SHOWN WITH. An adopt names a path, and that name can lead to other steps with no commit
 * here and no move of the session: the path gets a step and the person comes back, or another path gets its name.
 * A person who says yes was shown the steps that stood there when the call was prepared.
 *
 * The yes carries that as it does for an analysis (`./shownAnalysis.ts` · `approvalFor`), and `adoptPath` asks
 * before anything lands. The door is a symbol for the same reason, and the agent port is its one caller.
 */
import type { IsReplaced } from './shownAnalysis.js';

export const showPath = Symbol('hold the steps that an adopt of a path has');

export interface ShownPathOwner {
  /** Holds the steps that the path of this name has now. */
  [showPath](name: string): IsReplaced;
}
