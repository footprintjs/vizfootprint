/**
 * Does this session's dashboard declare which way its edges point, read
 * synchronously: the agent port asks it once, when it writes its menu, where an
 * awaited overview cannot be read. Not on the session's public interface: a
 * session the library built has it, as it has `viewActsNow`.
 */
export const directionDeclared = Symbol('direction declared');

export interface DirectionOwner {
  /** The declared relations never change while a dashboard lives, so neither does the answer. */
  [directionDeclared](): boolean;
}
