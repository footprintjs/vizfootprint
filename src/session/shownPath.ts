/**
 * WHAT AN ADOPT WAS SHOWN TO BRING OVER. An adopt names a path, and what that leads to can change with no commit
 * here and no move of the session: the path gets a step and the person comes back, another path gets its name, or
 * the page registers an analysis that an agent may not carry a step past. A person who says yes was shown what
 * stood there when the call was prepared.
 *
 * The yes carries that as it does for an analysis (`./shownAnalysis.ts` · `approvalFor`), and `adoptPath` asks
 * before anything lands. The door is a symbol for the same reason, and the agent port is its one caller.
 */
import type { Actor } from '../cause/index.js';
import type { IsReplaced } from './shownAnalysis.js';

export const showPath = Symbol('hold what an adopt of a path would bring over');

export interface ShownPathOwner {
  /** Holds what this actor would bring over now from the path of this name. */
  [showPath](name: string, actor: Actor): IsReplaced;
}
