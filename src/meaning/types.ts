/**
 * The shapes of the meaning table: what the app writes, what the check needs
 * to know about a view, and what is served. See `./README.md`.
 */

/** One row the app writes: what ONE kind of act on ONE view means for the data. */
export interface ActMeaning {
  readonly viewId: string;
  /** A kind the view declares it can make: the same names as `ViewInfo.selectionKinds`. */
  readonly kind: string;
  /** What the act does to the data, in the app's words. Never why a person would do it. */
  readonly means: string;
  /** How a person might ask for it, in the domain's words. */
  readonly phrases?: readonly string[];
}

/**
 * The few facts of a view the check needs. `ViewInfo` (`vizfootprint/session`)
 * satisfies it, so a host hands `overview().views` straight in.
 */
export interface ViewActs {
  readonly viewId: string;
  readonly label?: string;
  readonly selectionKinds: readonly string[];
  /** `false`: the view cannot be acted on, so it offers no act to give a meaning. */
  readonly canProbe?: boolean;
}

/** A row as served: the app's words, labelled as the app's. */
export interface DeclaredMeaning extends ActMeaning {
  readonly from: 'app';
}

/** One kind a view offers, with its meaning, or marked as not declared. */
export type ViewKindMeaning =
  | { readonly kind: string; readonly declared: true; readonly meaning: DeclaredMeaning }
  | { readonly kind: string; readonly declared: false };

/** A (view, kind) the dashboard offers and the table does not say. */
export interface UndeclaredAct {
  readonly viewId: string;
  readonly kind: string;
}

/** The checked table, answering lookups in both directions. */
export interface Meanings {
  /** interaction → words. `undefined` = the app declared nothing for it. */
  of(viewId: string, kind: string): DeclaredMeaning | undefined;
  /** One view, in the order the view declares its kinds: each kind with its meaning, or marked not declared. */
  forView(viewId: string): readonly ViewKindMeaning[];
  /** words → interaction: every declared row, for a model or a matcher to choose from. */
  all(): readonly DeclaredMeaning[];
  /** What the dashboard offers and the table does not say. */
  undeclared(): readonly UndeclaredAct[];
}

/** The answer of `readMeanings`: the served table, or every problem in sentences. */
export type MeaningsResult =
  | { readonly ok: true; readonly meanings: Meanings }
  | { readonly ok: false; readonly problems: readonly string[] };
