/**
 * WHICH CHARTS A SELECTION'S LINKS REACH — the overview's
 * `SelectionInfo.reaches` and `ClearedSelectionInfo.released`.
 *
 * The answer is derived on every read from the link graph and the selections
 * at the cursor; nothing is stored on a commit. So a seek, an undo or a link
 * edit moves it, and at one position it is the same whoever acted.
 *
 * It asks {@link carryingEdges}, the one owner of "which edge carries which
 * source into a consumer" — the same function `clausesReaching` re-phrases
 * each clause from, and the law the screen's `selectionForView` applies (the
 * property in `ui/src/contract/selection.reachLaw.test.ts` holds the two to
 * one answer). One hop: an edge carries the source's own selection, never a
 * response another edge sent, so with A→B and B→C a selection on A reaches B
 * only.
 *
 * It states what the link SENDS. Whether a chart draws it is the renderer's
 * fact and is not recorded here.
 *
 * Every per-view fact is kept in a `Map` and every answer is a list: a view
 * id is the caller's text and never becomes a property name.
 */
import { carryingEdges, type ClearedSelection } from './clausesReaching.js';
import { addressesOf } from './layers.js';
import type { ViewDecl } from '../def/types.js';
import type { LinkGraph } from '../links/index.js';
import type { PredicateClause } from '../data/index.js';
import type { ReachedView } from './types.js';

/** How a selection arrived at one chart, as the walk that judged it there found (`session.ts` · `reachedBySource`). */
export type ReachHow = ReachedView['how'];

/** Source address → consumer address → how it arrived. */
export type ReachHows = Map<string, Map<string, ReachHow>>;

/** Note how `from`'s selection arrived at `consumer`. */
export function noteHow(hows: ReachHows, from: string, consumer: string, how: ReachHow): void {
  const at = hows.get(from) ?? new Map<string, ReachHow>();
  at.set(consumer, how);
  hows.set(from, at);
}

/**
 * THE ORDER THE DEFINITION LISTS ITS VIEWS IN, each followed by its layers in
 * their declared order: the order `reaches` and `released` are listed in.
 *
 * WHY not the map's own order: the views map is built from `actors`, an
 * object, and JavaScript lists an object's integer-like keys first and in
 * numeric order (`{ b, 10, a, 2 }` iterates `2, 10, b, a`), so that order is
 * not the one the author wrote. The definition's one ordered list of views is
 * `encodings`, an array; it keeps the author's order. So: the views
 * `encodings` lists, in its order (a view listed twice counts once), then any
 * view that only `actors` names, in `actors`' key order. The views are fixed
 * when the dashboard is built (no act adds one), so there is no third kind.
 */
export function definitionOrder(views: ReadonlyMap<string, ViewDecl>, encodings: readonly { readonly viewId: string }[] | undefined): string[] {
  const ordered = new Map<string, ViewDecl>();
  for (const { viewId } of encodings ?? []) {
    const view = views.get(viewId);
    if (view !== undefined && !ordered.has(viewId)) ordered.set(viewId, view);
  }
  for (const [viewId, view] of views) if (!ordered.has(viewId)) ordered.set(viewId, view);
  return addressesOf(ordered.values());
}

/** Per source address: the charts it reaches, and (a cleared source) the views a `showAll` link in force at the cursor connects to it. Both lists in consumer order. */
export interface ReachesBySource {
  readonly reaches: ReadonlyMap<string, readonly ReachedView[]>;
  readonly released: ReadonlyMap<string, readonly string[]>;
}

/** The two keys one overview row gains: `reaches` on any selection, `released` on a cleared one. */
export interface ReachesFragment {
  readonly reaches?: readonly ReachedView[];
  readonly released?: readonly string[];
}

/**
 * Walk every consumer, in the order given ({@link definitionOrder}), and list
 * each source's charts. An entry for a source exists
 * only when its list is not empty.
 */
export function reachesBySource(input: {
  readonly consumers: Iterable<string>;
  readonly graph: LinkGraph;
  readonly live: ReadonlyMap<string, PredicateClause>;
  readonly cleared: ReadonlyMap<string, ClearedSelection>;
  /** How each source arrived at each consumer it reached; a pair not noted arrived `direct`. */
  readonly hows: ReachHows;
  /** The consumer's declared label, or undefined when none is declared. */
  readonly labelOf: (address: string) => string | undefined;
}): ReachesBySource {
  const reaches = new Map<string, ReachedView[]>();
  const released = new Map<string, string[]>();
  for (const consumer of input.consumers) {
    for (const { from, edge, onClear } of carryingEdges({ viewId: consumer, graph: input.graph, live: input.live, cleared: input.cleared })) {
      if (onClear === 'showAll') {
        const letGo = released.get(from) ?? [];
        letGo.push(consumer);
        released.set(from, letGo);
        continue;
      }
      const label = input.labelOf(consumer);
      const reached: ReachedView = {
        view: consumer,
        // `carryingEdges` never yields a `none` or `follow` edge, so the response is one of the four
        response: edge.response as ReachedView['response'],
        how: input.hows.get(from)?.get(consumer) ?? 'direct',
        ...(onClear !== undefined ? { held: onClear } : {}),
        ...(label !== undefined ? { label } : {}),
      };
      const list = reaches.get(from) ?? [];
      list.push(reached);
      reaches.set(from, list);
    }
  }
  return { reaches, released };
}
