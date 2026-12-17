import type { ResolvedColumn } from '../../../data/index.js';
import type { ViewDecl, ViewEncodingDecl } from '../../../def/types.js';
import { validateBindings, type Bindings, type Fit } from '../../../encoding/index.js';
import { layerAddressesOf, layerInfosOf } from '../../layers.js';
import { computeEffectiveEncodings, fitsWithFollows } from '../../effectiveEncodings.js';
import type { ColumnFacet, LayerInfo, EffectiveEncoding } from '../../types.js';
import type { LiveSession } from '../state.js';
import { currentGraph } from './graph.js';

/**
 * Every view's EFFECTIVE encoding under the link graph — the encoding kind
 * of edge, read through, never landed. Two passes: (1) each view's own fold
 * plus the channels it follows, ONE HOP — a follow reads the source's OWN
 * fold, never a binding the source is itself following, so two views may
 * point at each other and no cycle can form; where two edges reach one
 * channel, graph order decides (last wins); (2) each followed channel judged
 * by the TARGET's own rules through the one validator, against the other
 * views' effective bindings — a refused follow leaves the view's own binding
 * in place and reports the sentence. Reported, never filed: this is the lint
 * door running continuously, not a refused act.
 */
export function resolveEncodings(session: LiveSession, facets: readonly ColumnFacet[]): ReadonlyMap<string, EffectiveEncoding> {
  const key = JSON.stringify([[...session.activeEncodings.entries()], [...session.activeLinks.entries()], facets.map((f) => [f.field, f.type, f.role, f.scale])]);
  if (session.effectiveMemo?.key === key) return session.effectiveMemo.value;
  const { rules, ports } = session.runtime.encoding;
  const out = computeEffectiveEncodings({
    views: session.runtime.views,
    graph: currentGraph(session),
    facets,
    ownBindings: (viewId) => session.viewEncodings(viewId),
    rules,
    ports,
  });
  session.effectiveMemo = { key, value: out };
  return out;
}

/** What a set of verdicts depends on, spelled once for the view's and the layer's: the bindings judged, the other places' bindings, the graph, the columns. */
export function fitsKey(session: LiveSession, bindings: Bindings, others: Record<string, Bindings>, facets: readonly ColumnFacet[]): string {
  return JSON.stringify([bindings, others, [...session.activeLinks.entries()], facets.map((f) => [f.field, f.type, f.role, f.scale])]);
}

/** One view's verdicts, recomputed only when its bindings, the other views' bindings, or the columns changed. */
export function fitsOfView(session: LiveSession, viewId: string, surface: ViewEncodingDecl, facets: readonly ColumnFacet[]): Readonly<Record<string, readonly Fit[]>> {
  const effective = resolveEncodings(session, facets).get(viewId)!; // every view with a surface has an entry
  const bindings = effective.bindings;
  const others = bindingsOfOthers(session, viewId, facets);
  const key = fitsKey(session, bindings, others, facets);
  const hit = session.fitsMemo.get(viewId);
  if (hit !== undefined && hit.key === key) return hit.fits;
  const { rules, ports } = session.runtime.encoding;
  const fits = fitsWithFollows({ viewId, view: surface, bindings, facets, others, rules, ports, followed: effective.followed });
  session.fitsMemo.set(viewId, { key, fits });
  return fits;
}

/**
 * ONE LAYER's verdicts — the twin above asked of a layer, memoized under the
 * layer's ADDRESS. Three things differ, each because a layer is a PLACE and
 * not a node of the encoding graph:
 *
 *   - the facets are the LAYER's table's, handed in by the caller: a column
 *     the layer cannot draw is not a candidate for its channels, and judging
 *     it against `columns[defaultTable]` was the bug this closes;
 *   - its bindings are the ones the fold now carries under its address — its
 *     declared `initial`, which no `reencode` can move;
 *   - nothing is FOLLOWED (`followed: {}`): an encoding edge reaches a view,
 *     never a layer, so no channel here belongs to an edge.
 */
export function fitsOfLayer(session: LiveSession, address: string, surface: ViewEncodingDecl, facets: readonly ColumnFacet[], others: Record<string, Bindings>): Readonly<Record<string, readonly Fit[]>> {
  const bindings = session.viewEncodings(address);
  const key = fitsKey(session, bindings, others, facets);
  const hit = session.fitsMemo.get(address);
  if (hit !== undefined && hit.key === key) return hit.fits;
  const { rules, ports } = session.runtime.encoding;
  const fits = fitsWithFollows({ viewId: address, view: surface, bindings, facets, others, rules, ports, followed: {} });
  session.fitsMemo.set(address, { key, fits });
  return fits;
}

/**
 * The layers one view carries, as the overview serves them: the declared
 * facts from their one owner (`../../layers.ts` · `layerInfosOf`, `initial`
 * among them) with the encoding plane's verdicts for each beside them —
 * judged against the LAYER's own table, and absent when this cursor has no
 * columns for that table at all (a minted table before its act lands; see
 * {@link LayerInfo.fits}).
 *
 * `others` stays the VIEWS' bindings: `bindingsOfOthers` is per view because
 * a dashboard-scoped two-column rule is about the cockpit, and a layer is one
 * more place on it — asked at an address no view answers to, it names every
 * one of them.
 */
export function layerInfosAt(session: LiveSession, view: ViewDecl, columns: Readonly<Record<string, readonly ColumnFacet[]>>, defaultFacets: readonly ColumnFacet[]): readonly LayerInfo[] {
  const declared = layerInfosOf(view); // the declared facts, from their one owner
  // index-aligned with `declared` by construction: both are maps over `view.layers`, in declaration order
  return layerAddressesOf(view).map(([address, layer], i) => {
    const facets = columns[layer.table];
    if (facets === undefined) return declared[i]!; // nothing to judge against — and nothing claimed
    const surface: ViewEncodingDecl = { viewId: address, chartKind: layer.chartKind, channels: layer.channels };
    return { ...declared[i]!, fits: fitsOfLayer(session, address, surface, facets, bindingsOfOthers(session, address, defaultFacets)) };
  });
}

/** The other views' bindings ON SCREEN (effective under the link graph) — what a dashboard-scoped rule must read. */
export function bindingsOfOthers(session: LiveSession, viewId: string, facets: readonly ColumnFacet[]): Record<string, Bindings> {
  const effective = resolveEncodings(session, facets);
  const others: Record<string, Bindings> = {};
  for (const [id, view] of session.runtime.views) if (id !== viewId && view.encoding !== undefined) others[id] = effective.get(id)!.bindings; // every surfaced view has an entry
  return others;
}

/** One view's would-be bindings judged by the plane's validator, with the default table's facets. */
export function judgeBindings(session: LiveSession, viewId: string, bindings: Bindings, changed: readonly string[], cols: readonly ResolvedColumn[]) {
  const { rules, ports } = session.runtime.encoding;
  const facets = session.runtime.encoding.facetsOf(session.defaultTable, cols);
  return validateBindings({
    view: session.runtime.views.get(viewId)!.encoding!,
    bindings,
    facets,
    others: bindingsOfOthers(session, viewId, facets),
    rules,
    ports,
    changed,
  });
}
