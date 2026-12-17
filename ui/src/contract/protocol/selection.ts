import type { EmissionKind } from './capabilities.js';

/** One row as the contract sees it — a plain record; values are borrowed, never mutated. */
export type RenderRow = Readonly<Record<string, unknown>>;

/**
 * One view's live clause in the crossfilter, addressable by its source view:
 * what kind, which field, the DATA-space value, and a ready predicate that
 * evaluates a row under it (mirrors `src/data`'s `matchesClause` semantics on
 * every row that carries the column — pinned by a parity test; a row that does
 * not carry it is kept, see `predicate`).
 */
export interface SelectionClauseView {
  readonly kind: EmissionKind;
  /**
   * Layer 4: what THIS consumer does with the clause, read off the link graph's
   * edge from the clause's source view into the consumer — `filter` drops rows,
   * `highlight` dims them, `mirror` outlines the value, `navigate` moves the
   * viewport. Absent = the legacy rule (every clause filters) or the consumer's
   * own clause. A `none` edge or an absent edge never yields a clause at all.
   */
  readonly response?: 'filter' | 'highlight' | 'navigate' | 'mirror';
  /** For the two-column kinds ('cell', 'neighbourhood') this is the display-only joint label; the pair rides `fields`. */
  readonly field: string;
  /** For kind:'cell': the two-sided pair `[x side, y side]` (each side a value or [lo, hi]); for kind:'match': `{ values, exclude? }` or null; for kind:'neighbourhood': `{ seed, derivation, hops, to?, ids }` or null (`hops` is `null` for a path that found none, and `to` rides only on a path — protocol 1.4). */
  readonly value: unknown;
  /** The two-column kinds only — a cell's x/y fields, or a neighbourhood's two edge endpoints. */
  readonly fields?: readonly [string, string];
  /**
   * A row test under this clause. A row that does not CARRY the clause's
   * column (the key is absent — `field in row` is false) is never dropped by it:
   * a sentence about a column these rows do not have is not a claim about these
   * rows (`selection.ts` · `judgeable`, the read door's `unjudgeableColumn` one
   * tier down). A row that carries the column holding `null` is judgeable and
   * answers as it always did.
   */
  readonly predicate: (row: RenderRow) => boolean;
  /**
   * PROTOCOL 1.7 — THE CLAUSE REACHED THIS VIEW AND SAID NOTHING. FILLED by
   * the fold (`selection.ts` · `narrowedAt`) from the SESSION's own word: the
   * overview's `activeSelections[i].narrowedFor`, one entry per consumer the
   * clause reached and could not be judged on, keyed by the consumer's address
   * — the fold picks THIS view's entry, and no other. It is the column the
   * table this view reads does not have, and the sentence saying so — the
   * library's `unjudgeableWords`, quoted and never re-worded, so the receipt,
   * `why()`, the Sheet, the chip and a renderer all read one fact one way. The
   * `predicate` beside it already keeps every row lacking that column, so this
   * is the FACT and not the behaviour: what a renderer needs to say "the
   * selection from X filtered nothing here" the way the Sheet does
   * (`narrowedSaid`). Absent = the session did not say — every clause judged
   * on this view's table, a whole-dashboard fold (which names no consumer),
   * and a view's own clause. Never invented at this tier from the rows: the
   * session holds the table's columns at the cursor, a render tier holds a
   * window of them. The consumer's declared `label` rides the adapter's entry
   * and stops there — this shape is unchanged, so a 1.6 renderer never reads
   * it and draws byte-identically (pinned in `capabilities.test.tsx`).
   */
  readonly narrowed?: { readonly column: string; readonly reason: string };
  /**
   * PROTOCOL 1.9 — THE CLAUSE REACHED THIS VIEW THROUGH A DECLARED RELATION.
   * FILLED by the fold (`selection.ts` · `travelledAt`) from the SESSION's own
   * word: the overview's `activeSelections[i].travelled`, one entry per
   * consumer the clause travelled to, keyed by the consumer's address — the
   * fold picks THIS view's entry and no other. When it is present, `kind`,
   * `field` and `value` on this row are the TRAVELLED clause's — a `match` on
   * the relation's far column, the set of far values the source's pick became
   * (`{ values }`) — and `predicate` judges that column, so a renderer folds
   * the rows it holds and never joins. `via` is the relation travelled
   * (`path`, one hop today), the def's own `label` for it when it declares
   * one (never invented), and how many source rows the original clause
   * matched (`rows`) — what a renderer needs to say "the pick on X reached
   * these rows through planets.radius_ref → references.ref · N values" the
   * way the Sheet does (`travelledSaid`). `narrowed` and `via` never ride one
   * row: a travelled clause was judged. Absent = the clause arrived as its
   * source made it. Never invented at this tier: which tables a relation
   * joins, and what the source's rows held, are facts only the session's
   * engines hold. A 1.8 renderer never reads it and draws byte-identically
   * (pinned in `capabilities.test.tsx`).
   *
   * `from` is the SOURCE's own clause as the fold saw it — the `SelectionView`
   * row's `kind`, `field`, `value` and `fields`, which the wire already
   * carries (1.9, amended in the same unreleased train; nothing new crosses
   * the adapter). It is what tells a walk from a pick once both have become a
   * `match`: a `via.from.kind` of `'neighbourhood'` IS the walk, and its
   * `value` the recorded body — how `selfSelectedNeighbourhood` still answers
   * seed, derivation, hops and ids on the nodes after the walk travelled by
   * its ids (`selection.ts` · `walkClause`).
   */
  readonly via?: {
    readonly path: readonly { readonly from: { readonly table: string; readonly column: string }; readonly to: { readonly table: string; readonly column: string } }[];
    readonly label?: string;
    readonly rows: number;
    readonly from: { readonly kind: EmissionKind; readonly field: string; readonly value: unknown; readonly fields?: readonly [string, string] };
  };
}

/**
 * The clause-addressable selection (RP-1) — REPLACES the old flat
 * keep-predicate. Keyed by source viewId so a renderer can implement "dim
 * under everyone's brush but my own" without side channels: skip the
 * `selfClauseId` entry, fold the rest under `resolve`.
 *
 * `selfClauseId` is SINGULAR on purpose, and stays so under protocol 1.8. The
 * layering design named a plural (`selfClauseIds`) for a frame whose several
 * layers all read ONE fold; a fold per layer (`RenderLayer.selection`) makes
 * the plural unnecessary — each layer's fold has exactly one self, its own
 * address, and the frame's own fold has the view's.
 */
export interface RenderSelection {
  /** Verified row IDs for an inactive chart. An empty list withholds ambiguous outlines. */
  readonly rowOutline?: readonly string[];
  /** Method named by this selection's recorded intent. Values come only from the live clause. */
  readonly pickOrigin?: { readonly method: 'nearest' | 'radius' | 'box' | 'lasso'; readonly marks: number; readonly tied: boolean };
  /** sourceViewId → its live clause. One clause per view (the session's own rule). */
  readonly clauses: ReadonlyMap<string, SelectionClauseView>;
  /** How multiple clauses combine. Crossfilter is 'intersect' (AND). */
  readonly resolve: 'union' | 'intersect';
  /** The consuming view's viewId (its own `clauses` key), or null for a whole-dashboard fold with nothing to exclude. */
  readonly selfClauseId: string | null;
}
