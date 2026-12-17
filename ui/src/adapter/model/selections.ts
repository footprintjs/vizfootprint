import type { DATA_VERSION_REASONS } from 'vizfootprint/prose';

/** A live DATA-space selection (never pixels). */
export interface SelectionView {
  readonly viewId: string;
  /** For kind:'cell' this is the display-only joint label; the pair rides `fields` (D30). */
  readonly field: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  /** For kind:'cell': the two-sided pair `[x side, y side]`; for kind:'match': `{ values, exclude? }` (SET-1) or null. */
  readonly value: unknown;
  /** The two-column kinds only — a cell's x/y fields (D30), or a neighbourhood's two edge endpoints. */
  readonly fields?: readonly [string, string];
  /** The commit that landed this live selection — what a note (a saved selection) or a bring-over names. Absent on an older server. */
  readonly commitId?: string;
  /**
   * THE CONSUMERS THIS CLAUSE REACHED AND COULD NOT BE JUDGED ON — the
   * session's own word (`SelectionInfo.narrowedFor`, `src/session/types.ts`),
   * keyed by the consumer's ADDRESS (a viewId, or `view~layer`): the column
   * that consumer's table lacks, the library's sentence saying so
   * (`unjudgeableWords`, quoted as-is), and the consumer's declared `label`
   * when the map declares one. Carried through only when the wire carried an
   * entry WHOLE (`read/selections.ts` · `narrowedForOf` reads it structurally,
   * like `commitId`); the key is absent when the session did not say — every
   * selection judged everywhere it reached, and every older server. The fold
   * picks the consuming view's own entry into `SelectionClauseView.narrowed`
   * (`contract/selection.ts` · `narrowedAt`); the chip says every entry.
   *
   * This REPLACES a `narrowed?: { column, reason }` that nothing ever filled:
   * one word per selection was the WRONG SHAPE, since a selection is one entry
   * per SOURCE and "could not be judged" is a fact about that clause at ONE
   * CONSUMER's table (the same brush is narrowed on one chart and judged on the
   * next), so no host could keep the promise. Never inferred by the adapter
   * from rows or columns.
   */
  readonly narrowedFor?: Readonly<Record<string, NarrowedAtView>>;
  /**
   * THE CONSUMERS THIS CLAUSE REACHED THROUGH A DECLARED RELATION — the
   * session's own word (`SelectionInfo.travelled`, `src/session/types.ts`),
   * keyed by the consumer's ADDRESS like `narrowedFor`: the `match` on the
   * relation's far column that consumer judges (the pick became a set of far
   * values), and the relation it travelled, with its declared `label` when it
   * has one. Carried through only when the wire carried an entry WHOLE
   * (`read/selections.ts` · `travelledOf`, structural, `narrowedForOf`'s twin);
   * absent when the session did not say — nothing travelled, or an older
   * server. The fold picks the consuming view's own entry and judges the far
   * column with no join of its own (`contract/selection.ts` · `travelledAt`);
   * the chip says every entry. A consumer is under `travelled` OR under
   * `narrowedFor`, never both. Never inferred by the adapter from rows.
   */
  readonly travelled?: Readonly<Record<string, TravelledAtView>>;
  /**
   * THE CHARTS THIS SELECTION'S LINKS REACH — the session's own list
   * (`SelectionInfo.reaches`), in the definition's view order: each chart, the
   * response the link sends and how the selection arrived. Sent by the link;
   * whether a chart draws it is not recorded. One hop. Carried entry by entry,
   * each only when whole (`linkedView.ts` · `reachesOf`); absent when the
   * session listed none, and on an older wire. No component reads it yet.
   */
  readonly reaches?: readonly ReachedViewView[];
  /**
   * Cleared selections only: the charts a link in force connects to it whose
   * `onClear: 'showAll'` shows all their rows again (`ClearedSelectionInfo.released`).
   * The strings of the wire's list (`linkedView.ts` · `releasedOf`); absent
   * when none. No component reads it yet.
   */
  readonly released?: readonly string[];
}

/** One chart of {@link SelectionView.reaches}, as the session states it (`src/session/types.ts` · `ReachedView`). */
/** One table whose rows at a past position are not the rows its commit saw (`src/session/types.ts` · `NotJudged`), carried by `./notJudged.ts`. */
export interface NotJudgedView {
  readonly table: string;
  readonly reason: (typeof DATA_VERSION_REASONS)[number];
}

/** A reported table, including one whose reason this screen cannot interpret. */
export interface NotJudgedReport {
  readonly table: string;
  readonly reason: NotJudgedView['reason'] | 'unstated';
}

export interface ReachedViewView {
  /** The chart's address: a viewId, or `viewId~layerId` for a layer. */
  readonly view: string;
  readonly response: 'filter' | 'highlight' | 'navigate' | 'mirror';
  readonly how: 'direct' | 'travelled' | 'narrowed';
  /** Cleared selections only: the `onClear` that keeps something in force. */
  readonly held?: 'leave' | 'excludeAll';
  /** The chart's declared label; never invented. */
  readonly label?: string;
}

/** One consumer's entry of {@link SelectionView.narrowedFor}: `ReachingClause.narrowed`'s two words, plus the consumer's declared name when it has one. */
export interface NarrowedAtView {
  readonly column: string;
  readonly reason: string;
  readonly label?: string;
}

/** One end of a relation as the wire carries it (`src/links` · `ReachEnd`, verbatim JSON). */
export interface RelationEndView {
  readonly table: string;
  readonly column: string;
}

/** One consumer's entry of {@link SelectionView.travelled}: the clause as it arrived there, how, and the consumer's declared name (`src/session/types.ts` · `TravelledAt`). */
export interface TravelledAtView {
  /** The `match` on the far column — what the consumer judges. */
  readonly clause: { readonly kind: 'match'; readonly field: string; readonly values: readonly unknown[] };
  readonly via: {
    /** The relations travelled — one hop today, listed as a path: one for a semi-join, a walk's pair for a neighbourhood that travelled by its ids. */
    readonly path: readonly { readonly from: RelationEndView; readonly to: RelationEndView }[];
    /** The RELATIONS' declared label — one relation's, or a walk's pair joined as the path is spelled — when every one declares it; never invented. */
    readonly label?: string;
    /** How many source rows the original clause matched — for a walk, the recorded set's size. */
    readonly rows: number;
  };
  /** The CONSUMER's declared label (`NarrowedAtView.label`'s twin) — absent when the map declares none; the chip falls back to the address. */
  readonly label?: string;
}
