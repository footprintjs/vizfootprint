import type { Engine } from '../../data/index.js';
import type { SeriesGrain } from '../../def/types.js';

/** One declared table as the def states it (see `Overview.tables`). Nothing here is inferred from the rows. */
export interface TableInfo {
  readonly name: string;
  /**
   * Where the rows come from: a declared source (`format · via · at`, the
   * locator only when it is a string), inline rows / CSV text carried by the
   * def, or COMPUTED — an act made them, and no carrier holds them. The
   * computed arms are not an inline table said differently: nothing can refresh
   * one, and each says which act to ask instead.
   *
   * COMPUTED has two arms, because a computed table has two doors
   * (`../../def/actFilled.ts`). `aggregate` is a table nobody declared, MINTED
   * from the act's record — `derived` below carries its parent, its grouping
   * and the commit that cut it. `act` is a DECLARED table with no carrier,
   * FILLED by an act: everything else on this row — the key, the grain, the
   * absence vocabulary, the declared column count — is the def's, exactly as a
   * sourced table's is, and the facts the carrier arms would have given are
   * replaced by the ones that are true of it: `by`, the act that fills it;
   * `landed`, whether that act has landed at this cursor; and `at`, the COMMIT
   * that filled it, present exactly when it has.
   *
   * `at` is the row's DATING FACT, and it is here because without it a reader
   * could not tell which run landed the rows they are reading — a carrier arm
   * dates itself with a version and the minted row with `derived.at`, and this
   * row had neither. It is a commit id, like `derived.at` and unlike the
   * carrier arm's `at` (a locator): the arms are discriminated, and a reader
   * who has narrowed to `computed: 'act'` cannot reach the other meaning.
   */
  readonly source:
    | { readonly format: string; readonly via: string; readonly at?: string }
    | { readonly inline: 'rows' | 'csv'; readonly rows?: number }
    | { readonly computed: 'aggregate' }
    | { readonly computed: 'act'; readonly by: string; readonly landed: boolean; readonly at?: string };
  /** The engine the table routed to. */
  readonly engine: Engine;
  /** The declared row key, when the def states one — without it a refresh replaces the table and no row is addressable. */
  readonly key?: string;
  /** **Experimental.** The columns that say what a row is inside of, outermost first, when the def states them. */
  readonly levels?: readonly string[];
  /** **Experimental.** Present (true) when a row whose key is its last level value describes that box. */
  readonly boxRows?: true;
  readonly grain?: SeriesGrain;
  /**
   * The state columns and the vocabulary each of them speaks, when the table
   * declares any — a LIST, in declaration order, because silence belongs to a
   * column and not to the row (`../../data/silence.ts`). A `measurements` table
   * whose radius was measured, whose mass is a published bound and whose period
   * was never taken lists three, and the Sources tab shows all three: a tab
   * that showed the first would be telling a reader that one column speaks for
   * the row, which is the thing that is not true.
   */
  readonly absence?: readonly { readonly field: string; readonly states: readonly string[] }[];
  /** How many columns the def declares facets for (the engine may list more) — for a derived table, how many the ACT lands. */
  readonly declaredColumns: number;
  /**
   * The act that cut this table, when an act did: the parent it was cut from,
   * the group columns, the measure NAMES in the order they land as columns,
   * and the commit that made it.
   *
   * Names and words, never values — the rows are read through `viewQuery` like
   * any table's. The measure TREES stay on the commit: this is the Sources row,
   * and a reader asking what a measure computes is asking the act, not the map.
   */
  readonly derived?: {
    readonly of: string;
    readonly groupBy: readonly string[];
    readonly measures: readonly string[];
    readonly at: string;
  };
  /**
   * Present (true) on a SOURCED table nothing on this dashboard reads: no view or layer draws it, it is not the
   * parent of a derived table one does, and no declared relation ends at it. Every commit still stamps its version;
   * a reader of the commit log does not mark a commit "data moved" for it (`ui` · `movedSince`), because no number
   * on the screen came from it. Absent on every table something reads, so those rows keep their bytes.
   */
  readonly unread?: true;
}
