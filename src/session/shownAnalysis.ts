/**
 * WHICH ANALYSIS WAS SHOWN. An act that runs an analysis names it, and the page
 * can put another one under that name at any time (`registerAnalysis`), with no
 * commit. So where the session stands does not tell the two apart. A person who
 * says yes was shown the one that stood there when the call was prepared.
 *
 * The door is a symbol, as `./approvedAct.ts` has it: a session the library
 * built has it, and it is not on the session's public interface. The agent
 * port's prepared call is its one caller (`../agent/prepared.ts`).
 */
import type { DispatchAction } from './types.js';

export const showAnalysis = Symbol('hold the analysis that an act runs by its name');

export interface ShownAnalysisOwner {
  /**
   * Holds what stands now under the name that this act runs. From then on this very act, sent with an approval,
   * lands only while the same one stands there. Answers the question whether another one does; `undefined` for an
   * act that runs none by its name.
   */
  [showAnalysis](action: DispatchAction): (() => boolean) | undefined;
}
