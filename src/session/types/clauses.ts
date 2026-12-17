import type { FieldMapping, LinkResponse } from '../../links/types.js';
import type { PredicateClause } from '../../data/index.js';
import type { ClauseVia } from './selection.js';

// ── The view-query port: the sheet's window on a table, judged by the same laws as a chart. ──

/** A live (or remembered-on-clear) clause that reaches a view through the link graph, with the response its edge carries. */
export interface ReachingClause {
  /** The view whose gesture this is. An ADDRESS: `viewId`, or `viewId~layerId` when a layer of that view made it. */
  readonly from: string;
  /**
   * THE NAME A PERSON KNOWS `from` BY — the DECLARED label at that address,
   * resolved once by the session, or absent when nothing declared one.
   *
   * The order, and it stops at the first answer:
   * 1. `from` is a LAYER address (`view~layer`) → that layer's declared label
   *    ({@link LayerInfo.label});
   * 2. otherwise (or when the layer declares none) → the VIEW's declared label
   *    ({@link ViewInfo.label});
   * 3. otherwise → **nothing**: the key is absent, the consumer falls back to
   *    `from`, and no name is invented. A def that declares no labels gets
   *    byte-identical answers to before this field existed (omit, never
   *    invent). A layer whose view alone is labelled answers with the VIEW's
   *    label — that is the thing the person was looking at — and never with the
   *    view's label concatenated onto a layerId, which would manufacture a name
   *    nobody declared (contrast `../layers.ts` · `metaOf`, whose registry
   *    contract makes it fall back to the layerId).
   *
   * WHY it lives on the answer rather than in each consumer: the answer NAMES a
   * view, so the answer carries the name. `narrowed.reason` is already a
   * rendered sentence rather than a code for the same reason — the session holds
   * the definition, and every consumer that resolved a label for itself would
   * repeat the lookup and drift from the next one.
   */
  readonly fromLabel?: string;
  /** The clause as the consumer sees it — the edge's field mapping already applied. */
  readonly clause: PredicateClause;
  readonly response: LinkResponse;
  /**
   * Present exactly when the clause REACHED this consumer and the table it
   * reads could not judge it: the column that table lacks, and the sentence
   * saying so (`unjudgeableWords`). Such a clause filtered NOTHING — it is
   * still listed, because omitting a clause silently would make the read look
   * like a clause nobody sent (law 3: omit, never deny). Absent = it was
   * judged, which is every clause on a table that carries its columns.
   */
  readonly narrowed?: {
    readonly column: string;
    readonly reason: string;
  };
  /**
   * The edge's mapping entries that actually RENAMED one of this clause's
   * fields (`from !== to`) — the author naming a landing column, as opposed to
   * a field that reached unchanged (the crossfilter default, or an identity
   * pair). Read by the view-query door alone: when `narrowed.column` is one of
   * these `to` names, the miss is an AIM that missed — an author error, not a
   * coincidence to omit quietly — and the door refuses the read by name
   * instead of narrowing it away (`unjudgeableColumn`'s narrowing stays the
   * law for every clause that arrived unaimed). Absent = no mapping touched
   * this clause's fields.
   */
  readonly mappedFields?: readonly FieldMapping[];
  /**
   * Present exactly when this clause TRAVELLED a declared relation to reach
   * the consumer: `clause` is then the `match` on the relation's far column
   * (a column the consumer's table HAS — which is why `narrowed` is absent for
   * it, it was judged), and `via` says how — the relation ({@link ClauseVia})
   * and `from`, the clause the source actually made, so a window can say "the
   * pick on the scatter reached these rows through planets.radius_ref →
   * references.ref". Absent = the clause arrived as the source made it, which
   * is every clause on a table that carries its columns.
   */
  readonly via?: ClauseVia & { readonly from: PredicateClause };
}
