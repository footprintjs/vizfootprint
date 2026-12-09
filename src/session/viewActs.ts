/**
 * What each view of a session offers to be acted on, read synchronously: the
 * kinds of selection it can make and whether it can be acted on at all. The
 * same two facts `overview().views` states (one private owner in the session,
 * `voiceFacts`), handed to the agent port when it checks a meaning table at
 * registration, where an awaited overview cannot be read. Not on the session's
 * public interface: a session the library built has it, as it has
 * `pathEventOverview`.
 */
export const viewActsNow = Symbol('view acts now');

/** One view's acts, in the shape `vizfootprint/meaning` reads (`ViewActs`). */
export interface ViewActsNow {
  readonly viewId: string;
  readonly selectionKinds: readonly string[];
  readonly canProbe: boolean;
  /**
   * Present on a view that reads only through its layers: the layer addresses
   * (`viewId~layerId`) its gestures land under, from the session's one owner
   * of that fact (the link graph's `frame`, which the act door also reads).
   */
  readonly frame?: readonly string[];
}

export interface ViewActsOwner {
  [viewActsNow](): readonly ViewActsNow[];
}
