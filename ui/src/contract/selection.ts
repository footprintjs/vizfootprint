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

import { cellReader, cellSideClause, clauseMatcher, hasCell, clauseFromWire, isSQLNull, membershipOf, neighbourhoodValueFromWire } from 'vizfootprint/data';
import type { NeighbourhoodValueBody, PredicateClause, RangeEnd } from 'vizfootprint/data';
import type { ClearedSelectionView, LinkGraphView, SelectionView } from '../adapter/types.js';
import type { RenderRow, RenderSelection, SelectionClauseView, EmissionKind } from './types.js';

/** Keeps every row — the compiled form of "no filter", the one thing a cleared clause means. */
const KEEP_ALL = (): boolean => true;

/**
 * THE ONE OWNER OF THE MISSING-COLUMN LAW AT THIS TIER. A clause is a sentence
 * about a column. A row that does not CARRY that column cannot answer it, so
 * the clause does not exclude that row — it says nothing about it. This is the
 * read door's own law (`src/session/clausesReaching.ts` · `unjudgeableColumn`:
 * *a sentence about a column these rows do not have is not a claim about these
 * rows*) applied one tier down, where the fold happens over ROWS instead of a
 * table's column list — and it is the one place the compiled predicate
 * deliberately parts from `matchesClause`, which never meets such a row because
 * the door narrowed the clause away before it ran.
 *
 * THE EVIDENCE IS THE KEY, NOT THE VALUE. `hasCell` is the test. A row
 * that HAS the column holding `null` is judgeable and its answer does not
 * change: an IS-NULL point still matches it, a walk still keeps no null
 * endpoint (SQL's `IN (NULL)` is never true). Only a MISSING key is
 * unjudgeable. `hasCell` is `field in row` with the library's reading law
 * (`vizfootprint/data` · `rowRecord.ts`): a row may carry a column on its
 * prototype (a class-instance projection) and that column is still its own to
 * answer, as the demo's bridge (`judgedHere`) proved before this tier learned
 * the law; only a name `Object.prototype` also carries (`constructor`,
 * `toString`, …) must be the row's own, so a row without such a column is
 * kept like a row without any other.
 *
 * WHY a wrapper over the compiled test, not a pre-check inside each arm: every
 * arm returns a closure and the guard composes over any of them, so the kinds
 * cannot drift apart again. Before this, a missing column DROPPED the row for
 * a point, an interval, an including match and a neighbourhood, but KEPT it
 * for an IS-NULL point (`undefined == null`) and an excluding match (`!hit`) —
 * one missing column, six kinds, two answers, and nothing had decided. The
 * `cell` arm gets it on BOTH sides by composition (each side is compiled
 * through `compileClause`, which wraps); the `neighbourhood` arm names its two
 * endpoint columns, and a row missing EITHER cannot be shown to be outside the
 * induced subgraph. The direction, for a reader coming from the map: the map
 * removes an edge only when it can prove it unkeepable, and this tier drops a
 * row only when it can prove the sentence false — refuse on evidence, never on
 * ignorance.
 */
function judgeable(columns: readonly string[], test: (row: RenderRow) => boolean): (row: RenderRow) => boolean {
  // decided once, closed over — the hot loop is one key check per column and the test
  if (columns.length === 1) {
    const column = columns[0]!;
    return (row) => !hasCell(row, column) || test(row);
  }
  return (row) => !columns.every((column) => hasCell(row, column)) || test(row);
}

/**
 * COMPILE one clause into a row predicate — the whole of this tier's own work.
 * Every branch here is a shape of `PredicateClause`, never a shape of the wire:
 * what a triple MEANT was decided by `clauseFromWire` before this ran, and a
 * cell's two sides are lifted by the library's own `cellSideClause`, so the
 * compiler cannot form an opinion about a value the interpreter would read
 * differently. What it does instead is decide once — the string-or-number arm,
 * the bounds, the values list — and close over the answer, so the hot loop
 * carries no switch.
 */
function compileClause(clause: PredicateClause | null): (row: RenderRow) => boolean {
  if (clause === null) return KEEP_ALL; // no filter
  // Every arm below hands its test to `judgeable`: a row that does not carry the
  // clause's column is kept by it, whatever the kind and whatever the polarity.
  switch (clause.kind) {
    case 'point': {
      const { field, value } = clause;
      if (value === undefined) return KEEP_ALL; // cleared
      const read = cellReader(field);
      // IS NULL — the key present, the value null (or undefined); a missing key
      // is the guard's to keep, not this test's, so the two are no longer conflated
      if (value === null) return judgeable([field], (row) => read(row) == null);
      return judgeable([field], (row) => read(row) === value);
    }
    case 'interval':
      // the library's own test, decided once (`clauseMatcher`: each end kept, left out or absent) — one owner of
      // "is this row in the range", so this tier cannot read an end another way
      return clause.value === null ? KEEP_ALL : judgeable([clause.field], clauseMatcher(clause));
    case 'match': {
      const { field, values } = clause;
      // an empty list is the library's own rule, decided once: keep matches nothing, exclude keeps all
      if (values.length === 0) return clause.exclude === true ? KEEP_ALL : judgeable([field], () => false);
      // the library's ONE membership per list — built once, before a row is seen, so the hot loop is
      // a Set lookup and no scan of the list; the answer is `matchesClause`'s, three-valued logic included
      const { set, holdsNull } = membershipOf(values);
      const read = cellReader(field);
      // the guard sits OUTSIDE the polarity: an excluding match no longer keeps a
      // missing column by accident (`!hit`) — it keeps it by the law, like every arm
      if (clause.exclude !== true) return judgeable([field], (row) => set.has(read(row)));
      // NOT IN over a list holding a NULL is never TRUE — decided once, not per row
      if (holdsNull) return judgeable([field], () => false);
      return judgeable([field], (row) => {
        const v = read(row);
        return !isSQLNull(v) && !set.has(v);
      });
    }
    case 'cell': {
      const pair = clause.value;
      if (pair === null) return KEEP_ALL; // the whole cell cleared
      // each side is a point or an interval compiled through this very function,
      // so each side carries its own guard — a row missing the x column is kept
      // by the x side, and judged by the y side on its own column
      const px = compileClause(cellSideClause(clause.fields[0], pair[0]));
      const py = compileClause(cellSideClause(clause.fields[1], pair[1]));
      return (row) => px(row) && py(row);
    }
    case 'neighbourhood': {
      // The induced ego subgraph: an edge row is kept when BOTH endpoints are in
      // the walked set. Compiled the way this tier compiles everything — the
      // Set is built once, before a row is seen, so the hot loop is two lookups
      // and no membership scan. An empty set keeps NOTHING (the library's rule:
      // to mean "no filter" a neighbourhood clause is `null`, never an empty set).
      // The set is the library's own (`membershipOf` — the one the match arm asks
      // too): an id that is NULL to the engine is dropped from it, as the library's
      // filter drops it, because SQL's `IN (NULL)` is never true, so a null
      // endpoint is kept by no walk — a null VALUE, in a column the row has. A row
      // missing EITHER endpoint COLUMN is the guard's: it cannot be shown to be
      // outside the subgraph.
      const [source, target] = clause.fields;
      const { set } = membershipOf(clause.ids);
      const from = cellReader(source);
      const to = cellReader(target);
      return judgeable([source, target], (row) => set.has(from(row)) && set.has(to(row)));
    }
  }
}

/**
 * Build the row predicate for one clause on the wire. The reading is the
 * library's (`clauseFromWire`); only the COMPILATION is this tier's. `fields`
 * rides with kind:'cell' (the D30 compound) and is what makes its pair
 * authoritative — `field` there is a display label, never a column.
 */
export function clausePredicate(
  kind: EmissionKind,
  field: string,
  value: unknown,
  fields?: readonly [string, string],
): (row: RenderRow) => boolean {
  return compileClause(clauseFromWire(kind, field, value, fields));
}

/** An empty, render-safe selection (before any clause lands). */
export function emptySelection(selfViewId: string | null = null): RenderSelection {
  return { clauses: new Map(), resolve: 'intersect', selfClauseId: selfViewId };
}

/**
 * Derive one view's clause-addressable selection from the adapter state's
 * `selections` (the per-view commit fold). `selfViewId` names the consuming
 * view so its own clause is addressable for self-exclusion; pass `null` for
 * a whole-dashboard fold (e.g. the "N of M rows selected" readout).
 */
export function selectionForView(
  selections: readonly SelectionView[],
  selfViewId: string | null,
  resolve: 'union' | 'intersect' = 'intersect',
  links?: LinkGraphView,
  cleared: readonly ClearedSelectionView[] = [],
): RenderSelection {
  const clauses = new Map<string, SelectionClauseView>();
  // one lookup per (source, kind) into THIS consumer — built once per call, not once per clause
  const into = new Map<string, LinkGraphView['edges'][number]>();
  if (links !== undefined && selfViewId !== null) for (const e of links.edges) if (e.target === selfViewId) into.set(`${e.source}|${e.kind}`, e);
  // Layer 4, `onClear`: a source that CLEARED its selection still reaches a consumer whose edge says so.
  // `leave` keeps the last emission in force; `excludeAll` keeps nothing; `showAll` (the default) = the
  // clause is gone, exactly as before. Only a consumer with a graph and an edge from that source hears it.
  if (links !== undefined && selfViewId !== null) {
    const selecting = new Set(selections.map((s) => s.viewId));
    for (const c of cleared) {
      if (c.viewId === selfViewId || selecting.has(c.viewId)) continue;
      const edge = into.get(`${c.viewId}|${c.kind}`);
      if (edge === undefined || edge.response === 'none' || edge.response === 'follow') continue;
      const policy = edge.onClear ?? 'showAll';
      if (policy === 'showAll') continue;
      const to = (f: string): string => edge.mapping?.find((m) => m.from === f)?.to ?? f;
      const field = to(c.field);
      const fields = c.fields !== undefined ? ([to(c.fields[0]), to(c.fields[1])] as const) : undefined;
      // a `leave` keeps the clause AS IT REACHED this view — travelled where the session says it travelled (`travelledAt`)
      clauses.set(
        c.viewId,
        policy === 'leave'
          ? (travelledAt(c, selfViewId, edge.response) ?? { kind: c.kind, field, value: c.value, ...(fields !== undefined ? { fields } : {}), response: edge.response, predicate: clausePredicate(c.kind, field, c.value, fields), ...narrowedAt(c, selfViewId) })
          : { kind: 'match', field, value: { values: [] }, response: edge.response, predicate: () => false },
      );
    }
  }
  for (const s of selections) {
    // Layer 4: which edge carries this clause INTO the consumer decides what it does here.
    // No graph = the legacy rule (every clause filters). Self, or a whole-dashboard fold
    // (selfViewId null), keeps the clause as-is. A `none` edge or NO edge = the clause never arrives.
    let response: SelectionClauseView['response'] | undefined;
    let field = s.field;
    let fields = s.fields;
    if (links !== undefined && selfViewId !== null && s.viewId !== selfViewId) {
      const edge = into.get(`${s.viewId}|${s.kind}`);
      // an `encoding` edge never matches a clause's kind, so `follow` cannot reach here; the guard keeps the type honest
      if (edge === undefined || edge.response === 'none' || edge.response === 'follow') continue;
      response = edge.response;
      if (edge.mapping !== undefined) {
        const to = (f: string): string => edge.mapping!.find((m) => m.from === f)?.to ?? f;
        field = to(field);
        if (fields !== undefined) fields = [to(fields[0]), to(fields[1])];
      }
    }
    clauses.set(
      s.viewId,
      // the session's travelled clause for THIS consumer, when it said so — else the clause as the source made it (mapped, judged as ever)
      travelledAt(s, selfViewId, response) ?? {
        kind: s.kind,
        field,
        value: s.value,
        ...(fields !== undefined ? { fields } : {}),
        ...(response !== undefined ? { response } : {}),
        predicate: clausePredicate(s.kind, field, s.value, fields),
        ...narrowedAt(s, selfViewId),
      },
    );
  }
  return { clauses, resolve, selfClauseId: selfViewId };
}

/**
 * Protocol 1.9: the session's word that this clause TRAVELLED a declared
 * relation to reach THIS consumer — picked out of the source's per-consumer
 * map (`SelectionView.travelled`, keyed by the consumer's address, exactly as
 * `narrowedAt` picks `narrowedFor`) by the consuming view's own id, and
 * returned as the WHOLE clause row: the `match` on the relation's far column,
 * a predicate over that column, the edge's response, and `via`. Nothing (so
 * the caller folds the clause as the source made it) for a whole-dashboard
 * fold — `selfViewId === null` names no consumer — and for every consumer the
 * session did not name. The tier never joins: the set of far values IS the
 * session's answer, and `judgeable` keeps a row that lacks the far column as
 * it keeps any other.
 *
 * `via.from` is the source's own clause as this fold saw it — the row's
 * `kind`, `field`, `value` and `fields`, unmapped (a mapped clause never
 * travels: the session's `travelOf` lets an aim stand). WHY it rides here and
 * not only on the session: once a walk has become `id IN ids` at the nodes,
 * the row alone cannot say it was a walk, and the nodes must still light the
 * ego net from the recorded body (`walkClause`). The wire already carried it;
 * nothing new crosses the adapter.
 */
function travelledAt(s: Pick<SelectionView, 'travelled' | 'kind' | 'field' | 'value' | 'fields'>, selfViewId: string | null, response: SelectionClauseView['response'] | undefined): SelectionClauseView | undefined {
  const at = selfViewId === null ? undefined : s.travelled?.[selfViewId];
  if (at === undefined) return undefined;
  const value = { values: at.clause.values };
  const from = { kind: s.kind, field: s.field, value: s.value, ...(s.fields !== undefined ? { fields: s.fields } : {}) };
  return {
    kind: 'match',
    field: at.clause.field,
    value,
    ...(response !== undefined ? { response } : {}),
    predicate: clausePredicate('match', at.clause.field, value),
    via: { path: at.via.path, ...(at.via.label !== undefined ? { label: at.via.label } : {}), rows: at.via.rows, from },
  };
}

/**
 * Protocol 1.7: the session's word that this clause reached THIS consumer and
 * said nothing — picked out of the source's per-consumer map
 * (`SelectionView.narrowedFor`, keyed by the consumer's address; a layer
 * address is a key like any other) by the consuming view's own id, as
 * `{ column, reason }`. The consumer's `label` stays on the adapter side: the
 * contract's shape is unchanged, so the protocol stays 1.7 and a 1.6 renderer
 * never reads it and draws byte-identically (`capabilities.test.tsx`). NO key
 * at all when the session did not say (a spread of `{}`) — a whole-dashboard
 * fold (`selfViewId === null`) names no consumer and so carries none, and a
 * view's OWN clause never reaches itself. This tier never fills it from the
 * rows: the predicate beside it already keeps a row that lacks the column,
 * and the FACT that the table lacks it is the session's to state, not a
 * window's to infer.
 */
function narrowedAt(s: Pick<SelectionView, 'narrowedFor'>, selfViewId: string | null): { readonly narrowed?: SelectionClauseView['narrowed'] } {
  const at = selfViewId === null ? undefined : s.narrowedFor?.[selfViewId];
  return at === undefined ? {} : { narrowed: { column: at.column, reason: at.reason } };
}

/**
 * Does this clause NARROW the view it reached, or only colour it?
 *
 * The link graph has already decided whether the clause arrives at all
 * (`selectionForView` drops a `none` edge and an absent one). This is the
 * remaining half: `filter` (and a graph-less wire's `undefined`, the legacy
 * rule where every clause filters) narrows the rows; `highlight`, `navigate`
 * and `mirror` do not.
 *
 * It is exported because it is the rule {@link keepPredicate} folds by, and a
 * host that reads one clause's value BY HAND must narrow by exactly the same
 * rule or the dashboard says a link is off while the view moves anyway. The
 * demo restated this line for that purpose; a rule with two spellings is a
 * rule with two answers.
 */
export function filtersHere(clause: SelectionClauseView | undefined): clause is SelectionClauseView {
  return clause !== undefined && (clause.response === undefined || clause.response === 'filter');
}

/**
 * Fold a selection into ONE keep-predicate. By default the self clause is
 * excluded (crossfilter self-exclusion — "dim under everyone's brush but my
 * own"); pass `includeSelf: true` for the whole-dashboard truth.
 */
export function keepPredicate(
  selection: RenderSelection,
  opts: { readonly includeSelf?: boolean } = {},
): (row: RenderRow) => boolean {
  return foldPredicates(selection, (clause, viewId) => (opts.includeSelf || viewId !== selection.selfClauseId) && filtersHere(clause));
}

/**
 * Layer 4: the BRIGHT predicate a chart dims by — every clause that reaches this
 * view as a `filter` (rows the host already dropped; harmless to re-test) or a
 * `highlight` (rows kept, shown dim when they fail). Never the view's own clause.
 * With no link graph this equals `keepPredicate`, so nothing changes for a
 * consumer that predates links.
 */
export function brightPredicate(selection: RenderSelection): (row: RenderRow) => boolean {
  return foldPredicates(selection, dimsHere(selection));
}

/** The clauses `brightPredicate` folds: another view's, reaching this one as a `filter` or a `highlight`. */
const dimsHere = (selection: RenderSelection) => (clause: SelectionClauseView, viewId: string): boolean =>
  viewId !== selection.selfClauseId && (clause.response === undefined || clause.response === 'filter' || clause.response === 'highlight');

/**
 * Whether a selection made ELSEWHERE reaches this view to dim it: one clause at least that
 * `brightPredicate` folds. A view's own clause, a mirror or a navigate edge never does. A chart that
 * counts the part a selection keeps (a legend's `n of m`) says a part only while this is true.
 */
export function selectedElsewhere(selection: RenderSelection | undefined): boolean {
  if (selection === undefined) return false;
  const take = dimsHere(selection);
  for (const [viewId, clause] of selection.clauses) if (take(clause, viewId)) return true;
  return false;
}

/**
 * The `navigate` clause that reaches this view, if any: the source's interval as the viewport to show. Each end
 * is handed over as recorded: a value, `null` for no bound, or `{ exclusive: v }` for an end that leaves its value
 * out (a pressed histogram bar lands one) — a host reads it with `readEnd` (`vizfootprint/data`).
 */
export function navigateDomain(selection: RenderSelection): { readonly field: string; readonly range: readonly [unknown, unknown] } | null {
  for (const [viewId, clause] of selection.clauses) {
    if (viewId === selection.selfClauseId || clause.response !== 'navigate') continue;
    if (clause.kind !== 'interval' || clause.value == null) continue;
    const [lo, hi] = clause.value as readonly [unknown, unknown];
    return { field: clause.field, range: [lo, hi] };
  }
  return null;
}

function foldPredicates(selection: RenderSelection, take: (clause: SelectionClauseView, viewId: string) => boolean): (row: RenderRow) => boolean {
  const preds: ((row: RenderRow) => boolean)[] = [];
  for (const [viewId, clause] of selection.clauses) if (take(clause, viewId)) preds.push(clause.predicate);
  if (preds.length === 0) return () => true;
  if (selection.resolve === 'union') return (row) => preds.some((p) => p(row));
  return (row) => preds.every((p) => p(row));
}

/**
 * The consuming view's own live POINT value, as the string the `selected`
 * chart props expect — or null when it has none (no clause, a cleared clause,
 * or an interval). This is how a bar/map/table derives its selection outline
 * from the same addressable fold.
 */
export function selfSelectedValue(selection: RenderSelection): string | null {
  if (selection.selfClauseId === null) return null;
  const own = selection.clauses.get(selection.selfClauseId);
  if (!own || own.kind !== 'point' || own.value == null) return null;
  return String(own.value);
}

/** The consuming view's own live SET: the values it keeps or excludes. */
export interface SelfSelectedSet {
  /** The values, UNTYPED as they ride the clause (a mark compares via `String(v)` — see `markClass`); a set is never widened to strings. */
  readonly values: readonly unknown[];
  /** True when the set is an EXCLUDE (everything but these). */
  readonly exclude: boolean;
}

/**
 * The consuming view's own live selection as a SET (SET-1): a point is a
 * one-value keep-set, a match is its list and polarity, anything else (no
 * clause, cleared, an interval, a cell) is the empty keep-set. This is how a
 * bar/map/table outlines EVERY selected mark and knows whether shift-click
 * adds to a keep-set or an exclude-set — from the addressable fold, never
 * from local state.
 */
export function selfSelectedSet(selection: RenderSelection): SelfSelectedSet {
  const none: SelfSelectedSet = { values: [], exclude: false };
  if (selection.selfClauseId === null) return none;
  const own = selection.clauses.get(selection.selfClauseId);
  // a live clause of its own — cleared has ONE spelling, `null`, for every kind (src/session/README.md, beside law 6)
  if (own !== undefined && own.value !== null) return setOf(own) ?? none;
  // Layer 4 `mirror`: with no clause of its own, the view outlines the values a
  // mirror edge brings in — the union of every mirrored point/match keep-set.
  const mirrored: unknown[] = [];
  for (const [viewId, clause] of selection.clauses) {
    if (viewId === selection.selfClauseId || clause.response !== 'mirror') continue;
    const set = setOf(clause);
    if (set !== null && !set.exclude) for (const value of set.values) mirrored.push(value);
  }
  return mirrored.length > 0 ? { values: mirrored, exclude: false } : none;
}

/** A point's one value or a match's list, as a set; null for any other clause or a cleared one. */
function setOf(clause: SelectionClauseView): SelfSelectedSet | null {
  // a point's one value. A cleared point cannot reach here: the fold never lists one, and the own-clause guard above drops a `null`.
  if (clause.kind === 'point') return { values: [clause.value], exclude: false };
  // a walk is never a keep-set — not as the `neighbourhood` it was made, and not as the `match` it travelled into (`isWalk`):
  // its picture is the ego net a node-link READS (`selfSelectedNeighbourhood`), and a mirror edge outlines nothing for it
  if (clause.kind !== 'match' || clause.value === null || isWalk(clause)) return null;
  const body = clause.value as { readonly values: readonly unknown[]; readonly exclude?: boolean };
  return { values: body.values, exclude: body.exclude === true };
}

/**
 * The consuming view's own live INTERVAL value (`[lo, hi]`, numeric or ISO
 * strings) — or null when it has none (no clause, a cleared clause, or a
 * point). {@link selfSelectedValue}'s interval sibling: how a histogram
 * derives its brushed range (and its click-again-clears comparison) from the
 * same addressable fold. The single narrowing mirrors `clausePredicate`'s —
 * the wire only ever carries the session's `FilterRange` shape (file header).
 */
export function selfSelectedInterval(
  selection: RenderSelection,
): readonly [RangeEnd<number | string>, RangeEnd<number | string>] | null {
  if (selection.selfClauseId === null) return null;
  const own = selection.clauses.get(selection.selfClauseId);
  if (!own || own.kind !== 'interval' || own.value == null) return null;
  return own.value as readonly [RangeEnd<number | string>, RangeEnd<number | string>];
}

/** The consuming view's own live INTERVAL with the field it names. */
export interface SelfSelectedRange {
  readonly field: string;
  readonly bounds: readonly [unknown, unknown];
}

/**
 * The consuming view's own live interval AND its field — or null (no clause, a cleared clause, another
 * kind). {@link selfSelectedInterval} with the field kept, for a chart that can hold a range on more than
 * one axis (a scatter brushes x or y) or was re-encoded since: the field says which axis the range is on.
 */
export function selfSelectedRange(selection: RenderSelection): SelfSelectedRange | null {
  const bounds = selfSelectedInterval(selection);
  if (bounds === null) return null;
  return { field: selection.clauses.get(selection.selfClauseId!)!.field, bounds };
}

/** The consuming view's own live CELL: its field pair + the two sides. */
export interface SelfSelectedCell {
  readonly fields: readonly [string, string];
  /** `[x side, y side]` — each side a plain value or a `[lo, hi]` interval. */
  readonly values: readonly [unknown, unknown];
}

/**
 * The consuming view's own live CELL selection (D30) — or null when it has
 * none (no clause, a cleared cell, a non-cell clause, or a wire row that
 * lost its pair). The cell sibling of {@link selfSelectedValue} /
 * {@link selfSelectedInterval}: how a heatmap derives its selected-cell
 * outline AND its click-again-clears comparison from the addressable fold,
 * never from local state.
 */
export function selfSelectedCell(selection: RenderSelection): SelfSelectedCell | null {
  if (selection.selfClauseId === null) return null;
  const own = selection.clauses.get(selection.selfClauseId);
  if (!own || own.kind !== 'cell' || own.value == null || own.fields === undefined) return null;
  return { fields: own.fields, values: own.value as readonly [unknown, unknown] };
}

/** The consuming view's own live NEIGHBOURHOOD: the question it asked and the answer it recorded. */
export interface SelfSelectedNeighbourhood {
  /** The edges table's two endpoint columns, source side then target side. */
  readonly fields: readonly [string, string];
  /** The node the gesture landed on — what the walk started from. */
  readonly seed: unknown;
  /**
   * How the set was walked, as the commit RECORDED it — the library's own slot
   * ({@link NeighbourhoodValueBody.derivation}), which is typed open for this
   * exact reason: a commit older or newer than this ui build can name a
   * derivation this build does not mint, and it still selects by its recorded
   * `ids`. A consumer that branches on a derivation it knows must keep an
   * honest else.
   */
  readonly derivation: NeighbourhoodValueBody['derivation'];
  /**
   * HOW FAR the walk went, as the commit recorded it — the hops an `'ego'`
   * walk ASKED for, a `'path'`'s length in edges, a `'component'`'s farthest
   * distance ({@link NeighbourhoodValueBody.hops}).
   *
   * `null` is an ANSWER and not an absence: a path that found no path between
   * its two nodes says so. A consumer that draws or writes a distance keeps an
   * honest else for it rather than printing a `1` nobody walked.
   */
  readonly hops: number | null;
  /** The far end a `'path'` walk ran to — present only for a path, the one derivation whose question names a second node. */
  readonly to?: unknown;
  /** The walked set, the seed included — the answer, recorded with its question. */
  readonly ids: readonly unknown[];
}

/**
 * IS THIS ROW A WALK — the ONE reader of that question, for every consumer
 * that forks on it (`walkClause`, `setOf`, a node-link's `withoutWalks`). A
 * walk is a `neighbourhood` clause as its source made it, AND the `match` on
 * the nodes' key it becomes when it travels by its ids (`travelledAt` keeps
 * the source's clause on `via.from`; `src/session/README.md`, "A clause
 * travels a relation"). One owner, so a walk that travelled cannot be a walk
 * to the reader that lights the ego net and a keep-set to the one that
 * outlines a mirrored pick.
 */
export function isWalk(clause: SelectionClauseView): boolean {
  return clause.kind === 'neighbourhood' || clause.via?.from.kind === 'neighbourhood';
}

/**
 * The WALK in force on this frame: the view's own if it has one, else the one
 * that REACHED it.
 *
 * WHY the second half is not a widening of "self": on a node-link the two
 * halves of the act sit on two addresses by construction. The gesture is a
 * node's, but the clause is over the EDGES table (both endpoints in the set),
 * so it is spoken through the edges layer's bundle and lands under the edges
 * address — and the layer that must DRAW the answer is the nodes layer. A
 * reader that only ever looked at its own address would find nothing on the
 * one frame the kind exists for. Arrival is the permission: `selectionForView`
 * has already dropped every clause a `none` or absent link edge blocks.
 *
 * A walk that TRAVELLED to this frame arrives as a `match` on the nodes' key
 * (`travelledAt`; the session travels a walk by its ids — `src/session/README.md`,
 * "A clause travels a relation") and is still the walk: `via.from` carries
 * the clause the source made, and when that is a neighbourhood the row is
 * answered with the SOURCE's `fields` and `value` — the recorded body — so
 * the seed, derivation, hops and ids are read exactly as before it travelled.
 */
function walkClause(selection: RenderSelection): SelectionClauseView | null {
  const own = selection.selfClauseId === null ? undefined : selection.clauses.get(selection.selfClauseId);
  if (own !== undefined && own.kind === 'neighbourhood') return own;
  for (const [viewId, clause] of selection.clauses) {
    if (viewId === selection.selfClauseId || !isWalk(clause)) continue;
    if (clause.kind === 'neighbourhood') return clause;
    // travelled: the row's `fields` and `value` are the source's — the recorded body, read as before it travelled
    const from = clause.via!.from;
    return { ...clause, ...(from.fields !== undefined ? { fields: from.fields } : {}), value: from.value };
  }
  return null;
}

/**
 * The live NEIGHBOURHOOD selection on this frame (protocol 1.3) — or null when
 * there is none (no walk, a cleared walk, or a wire row that lost its endpoint
 * pair or its id list). The graph sibling of {@link selfSelectedValue} /
 * {@link selfSelectedInterval} / {@link selfSelectedCell}: how a node-link
 * lights the ego net a gesture just landed — the SEED as the focus and the
 * walked `ids` as what it touches — from the addressable fold, never from
 * local state.
 *
 * This is why the walked set is carried on the commit at all: the nodes draw
 * the answer the walk RECORDED, so the picture and the record cannot drift,
 * and a reader who travels back in time sees the ego net that walk found
 * rather than the one today's rows would give.
 *
 * Unlike its three siblings it answers for a `selfClauseId` of `null` too: they
 * are about the CONSUMING VIEW's own clause and have nothing to say without
 * one, while this is about the frame — and a whole-dashboard fold has no self
 * to exclude, so the walk in it is still the walk in force.
 */
export function selfSelectedNeighbourhood(selection: RenderSelection): SelfSelectedNeighbourhood | null {
  const walk = walkClause(selection);
  if (walk === null || walk.fields === undefined) return null;
  // the library's own door reads the recorded question — one place answers an absent seed
  // (`null`, UNNAMED), an unreadable derivation and an unreadable hop count, for every consumer
  const body = neighbourhoodValueFromWire(walk.value);
  if (body === null) return null;
  // `to` rides through only when the recorded body has one — an ego reader sees the same object it always did
  return { fields: walk.fields, seed: body.seed, derivation: body.derivation, hops: body.hops, ...('to' in body ? { to: body.to } : {}), ids: body.ids };
}
