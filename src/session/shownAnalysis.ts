/**
 * WHICH ANALYSIS WAS SHOWN. An act that runs an analysis names it, and the page
 * can register another one under that name at any time (`registerAnalysis`), with
 * no commit. So where the session stands does not tell the two apart. A person
 * who says yes was shown the one that stood there when the call was prepared.
 *
 * So the yes itself carries which one that was: the port notes it on the very
 * approval object that it sends, and the session asks before the act runs. It is
 * a note beside the object and no field of it, so nothing that a caller writes
 * can pass for one. A host that wraps `dispatch` hands on the approval that it
 * was given: a copy of it carries no note.
 *
 * An adopted path is named too, and its steps can change with no move of the session. The port notes that on the
 * approval in the same way (`../agent/prepared.ts` · `pathAt`), and `adoptPath` asks.
 *
 * The door is a symbol, as `./approvedAct.ts` has it: a session the library
 * built has it, and it is not on the session's public interface. The agent
 * port is its one caller (`../agent/prepared.ts`).
 */
import type { StatedApproval } from '../log/approval.js';
import type { DispatchAction } from './types.js';

/** Whether something else stands under the name now than what was shown. */
export type IsReplaced = () => boolean;

export const showAnalysis = Symbol('hold the analysis that an act runs by its name');

export interface ShownAnalysisOwner {
  /** Holds what stands now under the name that this act runs. `undefined` for an act that runs none by its name. */
  [showAnalysis](action: DispatchAction): IsReplaced | undefined;
}

const notes = new WeakMap<object, IsReplaced>();

/** Notes on an approval what it is for. */
export function approvalFor(approval: StatedApproval, isReplaced: IsReplaced | undefined): StatedApproval {
  if (isReplaced !== undefined) notes.set(approval, isReplaced);
  return approval;
}

/** The note on what a host stated as its approval, if the port left one there. */
export const notedOn = (stated: unknown): IsReplaced | undefined => notes.get(stated as object);
