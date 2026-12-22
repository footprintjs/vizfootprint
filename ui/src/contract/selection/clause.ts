import { cellSideClause, clauseMatcher, hasCell, clauseFromWire, type PredicateClause } from 'vizfootprint/data';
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
 * COMPILE one clause into a row predicate. The TEST is the library's own
 * (`clauseMatcher`, decided once per clause), so this tier cannot read a value
 * another way than the engine does: a `Date` cell is a moment here because it
 * is one there. What this tier adds is the missing-column law ({@link judgeable}),
 * and so it only names the columns each clause speaks about.
 */
function compileClause(clause: PredicateClause | null): (row: RenderRow) => boolean {
  if (clause === null) return KEEP_ALL; // no filter
  switch (clause.kind) {
    case 'point':
    case 'interval':
    case 'match':
      return judgeable([clause.field], clauseMatcher(clause));
    case 'cell': {
      const pair = clause.value;
      if (pair === null) return KEEP_ALL; // the whole cell cleared
      // each side is a point or an interval compiled through this very function, so each side carries its own
      // guard: a row missing the x column is kept by the x side, and judged by the y side on its own column
      const px = compileClause(cellSideClause(clause.fields[0], pair[0]));
      const py = compileClause(cellSideClause(clause.fields[1], pair[1]));
      return (row) => px(row) && py(row);
    }
    case 'neighbourhood':
      // a row missing EITHER endpoint column cannot be shown to be outside the subgraph
      return judgeable(clause.fields, clauseMatcher(clause));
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
