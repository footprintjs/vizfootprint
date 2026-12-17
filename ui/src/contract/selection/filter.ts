import type { RenderRow, RenderSelection, SelectionClauseView } from '../types.js';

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
