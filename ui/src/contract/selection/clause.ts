import {
  cellReader,
  cellSideClause,
  clauseMatcher,
  hasCell,
  clauseFromWire,
  isSQLNull,
  membershipOf,
  type PredicateClause,
} from 'vizfootprint/data';
import type { RenderRow, EmissionKind } from '../types.js';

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
