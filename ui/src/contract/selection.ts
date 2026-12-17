/**
 * The clause-addressable selection derivation — how the HOST builds a
 * {@link RenderSelection} from the session's per-view commit fold.
 *
 * The data already exists: `SessionViewState.selections` is the adapter's
 * projection of the session's `activeSelections` — one live clause per view,
 * itself the fold of that view's select/filter commits at the cursor. This
 * module turns those rows into addressable predicates so a renderer can dim
 * "under everyone's brush but my own" without a side channel, and so an app
 * never re-implements a keep-predicate matcher again (this REPLACES the flat
 * keep-predicate the charts used to receive).
 *
 * PREDICATE SEMANTICS — a deliberate mirror of `src/data`'s `matchesClause`
 * point/interval arms (`src/data/predicate.ts`), pinned by a parity test
 * (`selection.test.ts`) that runs BOTH over a value matrix.
 *
 * This block used to justify the mirror with a package rule — *"import src
 * TYPES, never src values"* — attributed to `adapter/types.ts`. That rule never
 * existed, and the note that said so then pointed at the next suspect: the
 * clause shape, "which is packaging work". **The packaging is now done, and it
 * was not the obstacle.** The library has an exports map (../../../PACKAGING.md)
 * and this package imports it by name; `vizfootprint/data` has exported
 * `matchesClause` all along, and the parity test below imports it through that
 * very door. Nothing about the seam was ever in the way.
 *
 * TWO things actually were, and only the first was ever named:
 *
 * 1. THE SHAPE — **now settled, and in the library.** `matchesClause` reads a
 *    `PredicateClause` — a typed union where a match carries `values`/`exclude`
 *    as SIBLING fields and a cell carries only `fields`. This tier reads the
 *    WIRE triple a commit carries: `{kind, field, value}` (+ `fields`), where a
 *    match's list rides INSIDE `value` as a `MatchValueBody` and a cell's
 *    `field` is the display label. That gap is one total function, and by
 *    `adapter/README.md`'s Law 3 it belonged in the LIBRARY, beside the shape
 *    it converts: the rule for reading a commit's value is the library's rule,
 *    and a copy of it in a consumer is the helper in the wrong repository. It
 *    is `clauseFromWire` in `src/data`, it comes through the
 *    `vizfootprint/data` door, and {@link clausePredicate} below CALLS it.
 *    There is one reading of a wire triple now, and it is not this file's.
 *
 * 2. THE STRATEGY, which is why this file still exists. These are not the same
 *    algorithm with two spellings. `clausePredicate` COMPILES a clause once —
 *    `selectionForView` calls it per clause, and the interval arm takes the
 *    library's own `clauseMatcher`, which decides its ends before a row is seen.
 *    `matchesClause` INTERPRETS, re-branching on kind and re-sniffing the
 *    bounds for every row. The folded predicate runs per row per frame over a
 *    90k-row table, so swapping the compiler for the interpreter would put a
 *    switch in the hottest loop the cockpit has. Two evaluators over ONE agreed
 *    clause can differ only in SPEED — which is the safe half, and is the half
 *    deliberately left as two. The dangerous half was two translations, and
 *    that one is closed.
 *
 * So what is left here is a compiler over the library's own clause, and the
 * test below is a DELEGATION check rather than a parity pin: it asserts that
 * `clausePredicate(...)` agrees with `matchesClause(row, clauseFromWire(...))`
 * — the same translation, evaluated the other way. The semantics it compiles
 * are therefore the clause's, stated once in `src/data`:
 *   - point: `undefined` = CLEARED (keep all) — which never reaches this
 *     tier since SET-1 drops a cleared point from the fold; `null` = IS NULL
 *     (`row[field] == null`). (Before SET-1 the overview collapsed a cleared
 *     point to null, so null had to mean "cleared" here and an IS-NULL point
 *     was unrepresentable — that collapse is gone, and so is the divergence.)
 *     Anything else = strict equality.
 *   - interval: `null` value = cleared (keep all); string bounds (ISO-8601
 *     dates, lexicographic == chronological) only ever match string cells;
 *     numeric bounds only numeric non-NaN cells; a `null` bound is half-open
 *     (only the present side is tested).
 *   - match (SET-1): `null` value = cleared (keep all); otherwise membership
 *     in the ONE set the library builds per list (`membershipOf`, SameValueZero
 *     — DuckDB's equality, no coercion) with SQL's three-valued answer: an
 *     entry or a row value that is NULL to the engine (NaN, ±Infinity, null,
 *     undefined — `isSQLNull`) is a member of nothing, and `exclude` keeps
 *     only a non-NULL value that is no member of a list holding no NULL. An
 *     empty keep-list matches nothing, an empty exclude-list keeps all.
 *   - cell (D30): the AND of both sides, each side lifted by the library's own
 *     `cellSideClause` — an array side is an interval, anything else a point.
 *     A cell whose `fields` never arrived, and any value the wire's declared
 *     shape does not cover, is CLEARED — `clauseFromWire`'s one fallback, so
 *     "keep-all is the only honest fallback" is now stated in one place too.
 *   - neighbourhood (protocol 1.3): the induced subgraph of the walked set — an
 *     edge row is kept when BOTH endpoint columns hold one of the walked
 *     `ids`, which is the edge set the network brightens for that gesture. An
 *     empty set keeps NOTHING (a walk that found nobody found nobody); "no
 *     filter" is spelled `null`, as it is for a match. The seed, derivation,
 *     hops and a path's `to` ride beside the ids as the QUESTION and are never
 *     part of the predicate — so which walk it was (protocol 1.4: two hops of
 *     ego, a path, a component) changes the ids and nothing else here.
 *
 * ONE thing the compiler adds that the interpreter does not carry, because the
 * interpreter never needs it: A ROW THAT DOES NOT CARRY THE CLAUSE'S COLUMN IS
 * KEPT (`judgeable`, below). At the library's read door `unjudgeableColumn`
 * narrows such a clause away against the table's column list before
 * `matchesClause` ever runs, and reports it (`ReachingClause.narrowed`). This
 * tier folds over ROWS with no column list in hand, so the same law is applied
 * per row, on the KEY (`hasCell`) and never the value. The delegation
 * check holds on every row that carries the column; on a row that does not,
 * the interpreter was never meant to be asked.
 */

export { clausePredicate } from './selection/clause.js';
export { emptySelection, selectionForView } from './selection/view.js';
export { filtersHere, keepPredicate, brightPredicate, selectedElsewhere, navigateDomain } from './selection/filter.js';
export {
  selfSelectedValue,
  type SelfSelectedSet,
  selfSelectedSet,
  selfSelectedInterval,
  type SelfSelectedRange,
  selfSelectedRange,
  type SelfSelectedCell,
  selfSelectedCell,
} from './selection/self.js';
export { type SelfSelectedNeighbourhood, isWalk, selfSelectedNeighbourhood } from './selection/walk.js';
