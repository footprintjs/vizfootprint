import type { CellClause, PredicateClause } from '../../../data/index.js';
import { probeClause } from '../../wire.js';
import { foldDiff, foldStateAt } from '../../../branches/index.js';
import type { CompareResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { extentStampedAt } from '../read/extent.js';
import { judgeableOn, clauseReaches } from '../read/selections.js';
import { selectedCount } from '../read/counts.js';

export async function rowsAtTip(session: LiveSession, tip: string): Promise<number | null> {
  const table = session.defaultTable;
  const clauses = await judgeableOn(session, table, clausesAtTip(session, tip, table), tip);
  return selectedCount(session, table, clauses, extentStampedAt(session, table, tip), tip);
}

/**
 * The clauses in force at one commit that reach `table`: the fold at that tip,
 * each selection rebuilt with the builder the live path uses. The per-table rule
 * is `clauseReaches` — a view's clause reaches every table, a layer's only its own.
 */
export function clausesAtTip(session: LiveSession, tip: string, table: string): PredicateClause[] {
  // a layer's clause on another table is that table's (clausesOn)
  return selectionsAtTip(session, tip).filter(({ viewId }) => clauseReaches(session, viewId, table)).map(({ clause }) => clause);
}

/** Every selection in force at one commit, by the address that made it: the fold at that tip, each clause rebuilt with the builder the live path uses. */
export function selectionsAtTip(session: LiveSession, tip: string): { readonly viewId: string; readonly clause: PredicateClause }[] {
  const out: { readonly viewId: string; readonly clause: PredicateClause }[] = [];
  for (const entry of foldStateAt(session.log.records, tip).values()) {
    if (entry.kind !== 'selection') continue;
    out.push({
      viewId: entry.viewId,
      clause:
        entry.clause.kind === 'cell'
          ? // a cell fold entry always carries its pair (fold.ts sets it from the record)
            { kind: 'cell', fields: entry.clause.fields!, value: entry.clause.value as CellClause['value'] }
          : entry.clause.kind === 'neighbourhood'
            ? // a neighbourhood entry carries its endpoint pair the same way — the walked ids are the predicate
              probeClause('neighbourhood', entry.clause.field, entry.clause.value, entry.clause.fields!)
            : // point, interval, match — the same builder the live path uses, so a match keeps its kind
              probeClause(entry.clause.kind, entry.clause.field, entry.clause.value),
    });
  }
  return out;
}

export async function compare(session: LiveSession, aRef: string, bRef: string): Promise<CompareResult> {
  // A ref is a path NAME when one exists, else it is taken as a commit id.
  const tipA = session.refs.tipOf(aRef) ?? aRef;
  const tipB = session.refs.tipOf(bRef) ?? bRef;
  const diff = foldDiff(session.log.records, tipA, tipB);
  if (!diff.ok) {
    const missing = diff.missing.join(', ');
    return { ok: false, gap: session.gapLedger.file('guard-failed', 'compare', `unknown path or commit id(s): ${missing}`, missing) };
  }
  return {
    ok: true,
    a: { ref: aRef, tip: tipA, rows: await rowsAtTip(session, tipA) },
    b: { ref: bRef, tip: tipB, rows: await rowsAtTip(session, tipB) },
    ancestor: diff.ancestor,
    changed: diff.changed,
    onlyA: diff.onlyA,
    onlyB: diff.onlyB,
  };
}
