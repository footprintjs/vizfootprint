/**
 * A WALK IS SHOWN ON ITS NODE. It is recorded on the view of the edges and asked for on a node, which another view
 * draws. The edges' view says where: `ViewOnScreen.nodes`.
 */
import type { DispatchAction } from 'vizfootprint/session';
import type { PlacementAnswer, ViewLookup, ViewOnScreen } from '../placementOf.js';
import { walkWords } from '../words.js';

type Walk = Extract<DispatchAction, { readonly seed: unknown }>;
/** Where a `select` of one value would be pressed on a view, or why it has no place there. */
type Pick = (viewId: string, field: string, value: unknown, views: ViewLookup) => PlacementAnswer;

/** Where the nodes of a walk are drawn; `undefined` for any other act, a cleared walk included, and where the edges' view does not say. */
export const nodesOfWalk = (act: DispatchAction, views: ViewLookup): ViewOnScreen['nodes'] =>
  'seed' in act && act.seed !== null ? views(act.viewId)?.nodes : undefined;

/**
 * The place is where a select of that node would be pressed. A path is asked for on the node it goes to, because on
 * the chart that press is the one that lands it. The words say which walk, since a press on a node with no words
 * would picture a pick of it. `undefined` = the edges' view does not say where its nodes are.
 */
export function walkPlace(act: Walk, views: ViewLookup, pick: Pick): PlacementAnswer | undefined {
  const nodes = nodesOfWalk(act, views);
  if (nodes === undefined) return undefined;
  const at = (node: unknown): PlacementAnswer => pick(nodes.viewId, nodes.field, node, views);
  // a path names two nodes: the one it starts from must be a node the view can name too
  const from = at(act.seed);
  const place = from.placed && act.walk?.derivation === 'path' ? at(act.walk.to) : from;
  return place.placed ? { placed: true, placement: { ...place.placement, words: `Ask for ${walkWords(act.seed, act.walk)}.` } } : place;
}
