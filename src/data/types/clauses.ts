// ── The clause kinds this seam evaluates. ──────────────────────────────────

/**
 * `value: unknown`, `value === null`, and `value === undefined` are THREE
 * distinct, meaningful states — mirrored exactly from the real Mosaic clause
 * factories this repo already depends on (verified against the installed
 * package):
 *   - a concrete value        → `("field" IN (value))`            (matches)
 *   - `value === null`        → `("field" IS NULL)`                (matches nulls)
 *   - `value === undefined`   → no predicate at all (the clause is CLEARED;
 *     `clausePoint`, `node_modules/@uwdata/mosaic-core/dist/src/SelectionClause.js:14-24`,
 *     only builds `isInDistinct` when `value !== undefined`, else the clause
 *     carries a `null` predicate — an inactive filter, not "match nothing").
 * `resolvePredicateSQL`/`matchesClause` (`predicate.ts`) replicate this
 * three-way split precisely so a `DataProvider` never silently reinterprets
 * a commit's semantics.
 */
export interface PointClause {
  readonly kind: 'point';
  readonly field: string;
  readonly value: unknown;
}

/**
 * An end of a range that LEAVES ITS VALUE OUT: `{ exclusive: 30 }` as the
 * high end is "less than 30", as the low end "more than 30". Exactly one own
 * key, holding one non-null bound of the pair's kind (`./rangeEnd.ts` is the
 * one reader and the one door rule). The word is the known one for a range
 * end (Vega's "left-inclusive, right-exclusive", SQL's `<` against `<=`);
 * "open" is not used, because this library already says "open" for an
 * ABSENT end.
 */
export interface ExclusiveEnd<T> {
  readonly exclusive: T;
}

/**
 * One end of a range: a plain value (KEPT: the end holds its value — `>=` /
 * `<=`), an {@link ExclusiveEnd} (LEFT OUT: `>` / `<`), or `null` (ABSENT: no
 * bound on this side). One spelling per meaning, so a range written without a
 * marker is the same bytes it always was.
 */
export type RangeEnd<T> = T | ExclusiveEnd<T> | null;

/**
 * The two ends of an interval, low first (see {@link RangeEnd}). `null` for
 * "no bound on this side" is a HALF-OPEN interval (field >= lo with no
 * ceiling, or field <= hi with no floor); an end may also leave its value out
 * (`[20, { exclusive: 30 }]` is 20 ≤ x < 30, the rule a histogram counts a
 * bin by). Both are this layer's own extension beyond what a real Mosaic
 * `clauseInterval` expresses (mirrors the `'match'` clause precedent above —
 * see `predicate.ts`'s `resolveIntervalSQL`). Both sides `null` is
 * deliberately UNREPRESENTABLE by this type — "no filter at all" is
 * `IntervalClause.value === null` (the whole clause cleared), never a
 * `[null, null]` tuple.
 */
export type IntervalBounds<T> = readonly [T | ExclusiveEnd<T>, RangeEnd<T>] | readonly [null, T | ExclusiveEnd<T>];

/**
 * `value === null` clears the interval (no predicate — matches everything),
 * mirroring `clauseInterval`'s `value != null ? isBetween(...) : null`
 * (`SelectionClause.js:70-82`). `[lo, hi]` is inclusive on both ends
 * (`isBetween` → SQL `BETWEEN`), matching Mosaic exactly. A bound may itself
 * be `null` for a HALF-OPEN interval — `[150, null]` is "150 or more",
 * `[null, 150]` is "up to 150" — or leave its value out —
 * `[{ exclusive: 150 }, null]` is "more than 150" — this layer's own
 * extensions (see {@link IntervalBounds}); at least one side must be non-null.
 *
 * A string-bounded pair is a DATE interval: the bounds are ISO 8601 date
 * strings in the documented spellings (the format a time-series chart's
 * brush emits, or an agent's `filter` tool call), compared as the MOMENTS
 * they are with the moment each cell is — never as text (`./rangeEnd.ts`,
 * the shared rule for a range's two ends). The two bound types never mix: one
 * interval is either numeric or string on both (non-null) ends.
 */
export interface IntervalClause {
  readonly kind: 'interval';
  readonly field: string;
  readonly value: IntervalBounds<number> | IntervalBounds<string> | null;
}

/**
 * A trivial IN-list predicate — NOT Mosaic's `clauseMatch` (see file header).
 * An empty `values` array matches nothing (never "everything"); to mean "no
 * filter", pass `null` as the whole clause, not an empty match. `exclude`
 * flips it to NOT IN — "everything but these" (so an empty exclude-list keeps
 * everything: nothing is excluded).
 */
export interface MatchClause {
  readonly kind: 'match';
  readonly field: string;
  readonly values: readonly unknown[];
  readonly exclude?: boolean;
}

/**
 * What a `match` commit CARRIES (`CommitRecord.value` for kind:'match'): the
 * IN-list and its polarity in ONE JSON-safe object, or `null` to clear — the
 * cleared-interval rule. Polarity rides the value, not the record, so every
 * replica of the wire (fold, recipe, adapter, agent) carries it without
 * learning a new field.
 */
export interface MatchValueBody {
  readonly values: readonly unknown[];
  readonly exclude?: boolean;
}
export type MatchValue = MatchValueBody | null;

/**
 * One SIDE of a `cell` selection (D30 — the compound-cell commit): either a
 * POINT value (strict equality; `null` means SQL IS NULL, exactly the point
 * clause's own rule) or an INTERVAL `[lo, hi]` (bucket bounds, inclusive both
 * ends, half-open allowed — the exact {@link IntervalBounds} discipline
 * above). The two are told apart by shape: an array side is an interval,
 * anything else is a point. `undefined` is deliberately NOT a side — a cell
 * has no per-side clearing; the WHOLE cell clears via
 * `CellClause.value === null`, mirroring a cleared interval.
 */
export type CellSide =
  | IntervalBounds<number>
  | IntervalBounds<string>
  | number
  | string
  | boolean
  | null;

/**
 * The compound CELL clause (D30): one heatmap-cell gesture selects on TWO
 * fields at once ("price 100–150 AND category Formal") and the predicate is
 * the AND of both sides — one gesture, ONE commit, never two
 * correlationId-linked ones. `fields` is `[x side, y side]`; `value` is the
 * matching side pair, or `null` to clear the whole cell (the cleared-interval
 * rule: `null` = no predicate, matches everything).
 */
export interface CellClause {
  readonly kind: 'cell';
  readonly fields: readonly [string, string];
  readonly value: readonly [CellSide, CellSide] | null;
}

/**
 * How a neighbourhood's id set was WALKED, on any network. THREE derivations,
 * all UNDIRECTED (either end joins — R1, `../session/neighbourhood.ts`). A
 * network that declares its direction answers two more, {@link DirectedDerivation}:
 *
 * - `'ego'` — the seed plus every node within the hops it asked for (1 or 2).
 * - `'path'` — the nodes IN ORDER from the seed to one other node (`to`), a
 *   shortest path, ties broken by row order.
 * - `'component'` — everything joined to the seed, however far.
 *
 * It is named (and recorded) rather than assumed because the set alone cannot
 * say which walk produced it, and a set nobody can re-walk is a number without
 * a question.
 */
export type NeighbourhoodDerivation = 'ego' | 'path' | 'component';

/**
 * The two walks that follow the direction of the edges. They run only where the
 * dashboard declares it (`end` on the two relations, `src/def/README.md`, law 8)
 * and are refused everywhere else, so neither name is ever recorded by a
 * dashboard that declares no `end`:
 *
 * - `'upstream'` — everything that leads to the seed.
 * - `'downstream'` — everything the seed reaches.
 *
 * WHY a type beside {@link NeighbourhoodDerivation} and not two more members of
 * it: a host that lists every member of that one keeps compiling, and keeps
 * being right about every dashboard it already has. {@link WalkAsk} accepts
 * both, so a switch over every name an ask may carry has two more cases.
 */
export type DirectedDerivation = 'upstream' | 'downstream';

/**
 * WHICH WALK a neighbourhood `select` asks for (R3) — absent on the act means
 * `{ derivation: 'ego', hops: 1 }`, so every caller written before the other
 * two walks existed lands the same bytes and the same record.
 *
 * - `derivation` — `'ego'` (the seed and everything within `hops` of it),
 *   `'path'` (the nodes IN ORDER from the seed to `to`) or `'component'`
 *   (everything joined to the seed, however far). Where the edges declare a
 *   direction, also `'upstream'` (everything that leads to the seed) and
 *   `'downstream'` (everything the seed reaches along it).
 * - `hops` — legal ONLY with `'ego'`, and 1 or 2: past two hops an ego set is
 *   most of any real graph (a POLICY of this build, not a limit of the walk).
 *   For everything joined to the seed, ask for the component instead. Every other
 *   walk ANSWERS its own distance, so none of them can be told one.
 * - `to` — REQUIRED with `'path'` and refused elsewhere. `to` equal to the
 *   seed is the trivial path (`hops: 0`, `ids: [seed]`); a `to` nothing joins
 *   to the seed is the honest "no path" (`hops: null`, `ids: [seed, to]`).
 *
 * Every one of those refusals is a sentence, and nothing lands. So is a walk
 * whose answer would be bigger than a commit records
 * (`NEIGHBOURHOOD_ID_CEILING`, `./neighbourhood.ts`) — that one is filed under
 * `result-too-large`, because no re-reading of the declaration repairs it.
 *
 * ```ts
 * await session.dispatch({ verb: 'select', viewId, field: 'source', seed: 'flu', walk: { derivation: 'path', to: 'strep' }, cause });
 * // → one commit: { seed: 'flu', derivation: 'path', hops: 2, to: 'strep', ids: ['flu', 'cold', 'strep'] }
 * ```
 */
export interface WalkAsk {
  readonly derivation?: NeighbourhoodDerivation | DirectedDerivation;
  readonly hops?: 1 | 2;
  readonly to?: unknown;
}

/**
 * What a `neighbourhood` commit CARRIES (`CommitRecord.value` for
 * kind:'neighbourhood'): the QUESTION — the `seed` the gesture landed on, the
 * `derivation` that walked from it, how many `hops` — and the ANSWER it
 * produced, the materialized `ids`, in ONE JSON-safe object; or `null` to
 * clear (the cleared-interval rule, and the match body's own shape).
 *
 * WHY the answer is recorded and not only the question: a read at a cursor
 * answers about THAT cursor, and the walk is over rows a later act may change
 * (a derived column, a live filter). A record carrying only the seed would
 * re-walk today's rows and answer a question nobody asked. The question rides
 * beside the answer so the act stays legible and could be walked again — the
 * shape every serious tool converges on (Cytoscape collections, Gephi ego
 * filters, Graphistry expanders).
 */
export interface NeighbourhoodValueBody {
  /**
   * The node the walk started from, as the edges hold it: one of the `ids`. `null` means
   * the seed is UNNAMED: a walk projected from a clause with no commit behind it
   * (`../session/wire.ts`), never a node whose key is `null`.
   */
  readonly seed: unknown;
  /**
   * The walk this body records. {@link NeighbourhoodDerivation} and
   * {@link DirectedDerivation} are what THIS version MINTS; the slot is typed open because a body read back from a log or
   * a saved picture written by another build may name a derivation this one does
   * not — it still selects by its recorded `ids`. A consumer that branches on a
   * derivation it knows must keep an honest else.
   */
  readonly derivation: NeighbourhoodDerivation | DirectedDerivation | (string & {});
  /**
   * HOW FAR THE WALK WENT — one number per derivation, and each of them is
   * about a different thing:
   *
   * - `'ego'`: the hops it ASKED for (1 or 2). A one-hop walk on a graph two
   *   hops wide still asked one hop.
   * - `'path'`: the path's LENGTH in edges — `0` for the trivial path (`to` is
   *   the seed), and `null` when NO PATH exists.
   * - `'component'`, `'upstream'`, `'downstream'`: the FARTHEST node's
   *   distance from the seed (`0` when the walk found only the seed).
   *
   * WHY `null` is a value and not an absence: "these two nodes, and nothing
   * joining them" is an ANSWER, and a reader renders what arrived rather than
   * re-walking to check it (the same law `derivation` states above — a body
   * read back from another build's log may carry a number this one would not
   * mint). A consumer that formats a distance keeps an honest else for `null`.
   */
  readonly hops: number | null;
  /**
   * The far end a `'path'` walk ran TO — present only for `'path'`, because it
   * is the only derivation whose question names a second node.
   *
   * It rides beside `seed` rather than inside `ids` because it is part of the
   * QUESTION: `ids` is the path it found (and, when there is none, just the two
   * nodes), and a re-ask needs to know which of them was asked for.
   */
  readonly to?: unknown;
  /**
   * The materialized set, the seed included — the answer, recorded with its
   * question. The ORDER is the walk's own: every walk but `'path'` puts the
   * seed first, then by distance, then row order; `'path'` puts the nodes in
   * order from the seed to `to` (or, with no path, just those two). Every node
   * is named as the edges hold it, and a date by its ISO text.
   */
  readonly ids: readonly unknown[];
}
export type NeighbourhoodValue = NeighbourhoodValueBody | null;

/**
 * The NEIGHBOURHOOD clause: one gesture on a node selects the ties INSIDE the
 * walked set — the INDUCED ego subgraph. `fields` is the edges table's two
 * endpoint columns (`[sourceColumn, targetColumn]`) and a row is kept when
 * BOTH endpoints are in `ids`, which is exactly the edge set the network chart
 * brightens for that gesture (`ui/src/charts/VizNetwork.tsx`) and what every
 * named tool returns for a depth-1 ego filter (Cytoscape `neighborhood()`,
 * Gephi, Neo4j Bloom's expand).
 *
 * WHY BOTH and not EITHER: an id set is CLOSED (seed + its neighbours), so
 * "either endpoint" also keeps a neighbour's tie to a stranger — an edge the
 * seed does not touch, whose far end is not in the recorded set and is drawn
 * dim. A gesture's rows must be the ones its own highlight promised.
 *
 * WHY a kind of its own, given that the predicate is an AND: for the reason
 * {@link CellClause} is one — ONE gesture must land ONE commit, over a value
 * (the walk) that is recorded whole. Two composed clauses would be two acts
 * and two records of half a question.
 *
 * `ids` is the clause tier's own sibling field, exactly as a match's
 * `values` is: the seed, derivation and hops the wire carries
 * ({@link NeighbourhoodValueBody}) are the act's provenance, not part of the
 * predicate. An empty `ids` keeps nothing (a real always-false predicate,
 * never "everything") — to mean "no filter", the clause is `null`, the same
 * rule the match kind follows.
 */
export interface NeighbourhoodClause {
  readonly kind: 'neighbourhood';
  readonly fields: readonly [string, string];
  readonly ids: readonly unknown[];
}

export type PredicateClause = PointClause | IntervalClause | MatchClause | CellClause | NeighbourhoodClause;

/**
 * The ONE display spelling of a cell's joint field ("price × category") —
 * carried in slots that expect a single field name (`CommitRecord.field`, a
 * commit-log chip). Display-only, NEVER parsed: the authoritative pair always
 * rides `fields`.
 */
export function cellFieldLabel(fields: readonly [string, string]): string {
  return `${fields[0]} × ${fields[1]}`;
}

/**
 * The ONE display spelling of a neighbourhood's joint field
 * ("source ↔ target") — the same slot, and the same display-only law, as
 * {@link cellFieldLabel}: carried where a single field name is expected
 * (`CommitRecord.field`, a commit-log chip), NEVER parsed. The authoritative
 * pair always rides `fields`. The arrow is `↔` and not `×` because the two
 * columns are the two ENDS of one edge, not two axes of a grid — a reader who
 * sees the label should read "one edge", and the predicate keeps the edges
 * whose BOTH ends are inside the walked set.
 */
export function neighbourhoodFieldLabel(fields: readonly [string, string]): string {
  return `${fields[0]} ↔ ${fields[1]}`;
}

/**
 * The TWO-COLUMN kinds — THE one array literal. A kind here carries its
 * authoritative column pair in `fields` and only a display label in the
 * single-field slots (`CommitRecord.field`, a chip).
 *
 * WHY it is data and exported: the fork is asked about a KIND long before a
 * clause exists — a wire triple's arm, a saved condition, a `CommitInput` the
 * log judges (`../log/log.ts`), a saved-selection rebuild (`../session`) — and
 * {@link clauseFields} can only answer it for an already-built clause. Two
 * spellings of one rule are two chances to disagree; the third pair kind lands
 * here, once.
 */
export const PAIR_CLAUSE_KINDS = ['cell', 'neighbourhood'] as const;

/** Whether a clause KIND carries its columns as a `fields` pair ({@link PAIR_CLAUSE_KINDS}). */
export function isPairKind(kind: string): kind is (typeof PAIR_CLAUSE_KINDS)[number] {
  return (PAIR_CLAUSE_KINDS as readonly string[]).includes(kind);
}

/**
 * Every column a clause reads — ONE field for point/interval/match, BOTH for
 * a cell (D30) and for a neighbourhood (its two edge endpoints). The single
 * place an engine asks "which columns must exist for this clause?" so no
 * consumer ever forks on `kind` for it.
 */
export function clauseFields(clause: PredicateClause): readonly string[] {
  return isPairClause(clause) ? clause.fields : [clause.field];
}

/**
 * One clause, a list of them, or none — as the LIST every engine walks. The
 * single place `null` and a bare clause become the same shape, so two engines
 * cannot disagree about what "no predicate" is (it is the empty list, whose
 * descriptor is the cleared one — `resolvePredicateSQL`).
 */
export function clauseList(clause: PredicateClause | readonly PredicateClause[] | null): readonly PredicateClause[] {
  return clause === null ? [] : Array.isArray(clause) ? (clause as readonly PredicateClause[]) : [clause as PredicateClause];
}

/** {@link isPairKind} over a BUILT clause — the narrowing the union needs, still reading the one array. */
export function isPairClause(clause: PredicateClause): clause is CellClause | NeighbourhoodClause {
  return isPairKind(clause.kind);
}
