/**
 * Does this session's dashboard declare `levels` on a table, read
 * synchronously for the agent port's menu, as `./declaredDirection.ts` is and
 * for the same reason.
 */
export const levelsDeclared = Symbol('levels declared');

export interface LevelsOwner {
  /** The declared tables never change while a dashboard lives, so neither does the answer. */
  [levelsDeclared](): boolean;
}
