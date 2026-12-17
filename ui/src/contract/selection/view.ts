import type { ClearedSelectionView, LinkGraphView, SelectionView } from '../../adapter/types.js';
import type { RenderSelection, SelectionClauseView } from '../types.js';
import { clausePredicate } from './clause.js';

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
