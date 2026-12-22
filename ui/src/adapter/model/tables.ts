/** Provenance of one table's source: what the carrier vouched for when it was read. */
export interface SourceInfoView {
  readonly format: string;
  readonly via: string;
  readonly at?: string;
  readonly version: string;
  readonly retrievedAt: string;
  readonly rows: number;
}

/**
 * One declared RESOURCE as the overview carries it — a declared source that is
 * NOT a table (`vizfootprint/source`): where its bytes came from, what the
 * carrier vouched for, and how BIG they are. There is no `rows` and there is no
 * body: the payload never crosses this wire, so a cockpit shows a size and a
 * version and nothing it would have to decode.
 */
export interface ResourceInfoView {
  readonly format: string;
  readonly via: string;
  readonly at?: string;
  readonly version: string;
  readonly retrievedAt: string;
  /** How many bytes landed. */
  readonly bytes: number;
  /**
   * `'arriving'` while this resource's bytes are on the wire — absent when they
   * are simply held. The fields above always describe the bytes the dashboard
   * HOLDS (yesterday's, during a re-read), because a partially arrived resource
   * lands no version: a cockpit says "arriving" beside the size it has, never a
   * size it is guessing at.
   */
  readonly state?: 'arriving';
}

/**
 * One measure as a person PICKED it: a name to land it under, one reducer, one
 * column to fold. Not a tree — the tree is minted at the door
 * (`createSessionView().addAggregate`), so no screen has to know the grammar,
 * and a picker that offered a shape the library does not have would be a second
 * grammar to keep in step.
 */
export interface MeasurePick {
  /** The column it lands as, on the derived table. */
  readonly as: string;
  /** One of the library's `REDUCER_OPS` — offered from there, judged by the session. */
  readonly op: string;
  /** The column it folds. */
  readonly of: string;
}

/** What an aggregate act needs beyond its name: the group columns (`[]` = the whole table as one row) and the measures, in the order they land as columns. */
export interface AggregatePick {
  readonly groupBy: readonly string[];
  readonly measures: readonly MeasurePick[];
}

/** One table VISIBLE AT THE CURSOR as the def — or the act that cut it — states it; nothing inferred from the rows. */
export interface TableView {
  readonly name: string;
  /** A declared source (`format · via · at`, the locator only when it was a string), inline rows / CSV text carried by the def, COMPUTED by an act (nothing can refresh it — {@link TableView.derived} says which act to ask instead), or `unstated` when the wire's entry could not be read (the table still counts). */
  readonly source: { readonly format: string; readonly via: string; readonly at?: string } | { readonly inline: 'rows' | 'csv'; readonly rows?: number } | { readonly computed: 'aggregate' } | { readonly unstated: true };
  readonly engine: string;
  readonly key?: string;
  /** The columns that say what a row is inside of, outermost first, when the table declares them. */
  readonly levels?: readonly string[];
  /** A row whose key is its last level value describes that box. */
  readonly boxRows?: true;
  readonly grain?: { readonly bucket?: string; readonly reducer?: string; readonly collapsedFrom?: number; readonly note?: string };
  /**
   * The state columns and the vocabulary each speaks — a LIST, because silence
   * belongs to a column and not to the row (`vizfootprint/data` · `silenceOfDecl`).
   * A `measurements` table declares one per measured quantity, and the Sources
   * tab shows all of them: one shown alone would tell a reader that a single
   * column speaks for the whole row.
   */
  readonly absence?: readonly { readonly field: string; readonly states: readonly string[] }[];
  readonly declaredColumns: number;
  /**
   * The act that cut this table, when an act did: the parent it read, the group
   * columns, the measure NAMES in the order they land as columns, and the
   * commit that made it. Names and words, never values — the rows are read
   * through the sheet's port like any table's.
   */
  readonly derived?: { readonly of: string; readonly groupBy: readonly string[]; readonly measures: readonly string[]; readonly at: string };
  /** A sourced table nothing on the dashboard reads (`TableInfo.unread`): its refresh marks no commit "data moved". */
  readonly unread?: true;
}

/** What a refresh's delta says: exact by the declared row key, or a plain replace when there was no usable key. */
export type RefreshDeltaView =
  | { readonly keyed: true; readonly key: string; readonly added: number; readonly updated: number; readonly removed: number; readonly unkeyed: number }
  | { readonly keyed: false; readonly replaced: number; readonly keyAbsent?: string };

/** One table's answer to a refresh, as the journal keeps it — three arms validated off the wire, and `unreadable` when the wire carried something else (the answer is kept as a fact that could not be read, never dropped or invented). */
export type RefreshOutcomeView =
  | { readonly unchanged: true; readonly version: string }
  | { readonly changed: true; readonly from: string; readonly to: string; readonly retrievedAt: string; readonly rows: number; readonly delta: RefreshDeltaView; readonly materialisedLost?: readonly string[] }
  | { readonly refused: true; readonly reason: string; readonly message: string }
  | { readonly unreadable: true };

/** One refresh in the data journal: when it ran, which tables were asked, what each answered. */
export interface RefreshRecordView {
  readonly at: string;
  readonly asked: readonly string[];
  readonly tables: Readonly<Record<string, RefreshOutcomeView>>;
}
