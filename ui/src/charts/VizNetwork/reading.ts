/**
 * WHAT BOTH DRAWINGS READ THE SAME WAY: which nodes and edges have a place, where each one stands, what is selected and
 * what the other views left bright. The two bodies differ in what they draw with it, never in the answer.
 */
import { useMemo } from 'react';
import { selfSelectedNeighbourhood, type SelfSelectedNeighbourhood, type SelfSelectedSet } from '../../contract/selection.js';
import { setAsDrawn } from '../../primitives/heldValues.js';
import { selectedSet, useBrightPredicate } from '../../primitives/useSelection.js';
import { placedEdge, placedNode } from '../positions/network.js';
import { frameOf, withoutWalks, type Frame } from './layout.js';
import type { NetworkEdge, NetworkNode, VizNetworkProps } from './types.js';
import { walkedNodes } from './walkedNodes.js';

export interface NetworkReading {
  /** The nodes and the edges that have a place, or all of them where a layout finds the places. */
  readonly nodes: readonly NetworkNode[];
  readonly edges: readonly NetworkEdge[];
  readonly frame: Frame;
  /** The view's own selected keys, and the same as this frame names them. */
  readonly set: SelfSelectedSet;
  readonly drawnSet: SelfSelectedSet;
  /** The walk in force, the ids it reached and the id it began at. */
  readonly walked: SelfSelectedNeighbourhood | null;
  readonly reached: ReadonlySet<string> | null;
  readonly seed: string | null;
  /** Does this node survive the OTHER views' clauses and the walk? No row is no evidence, so it stays bright. */
  readonly nodeSurvives: (id: string) => boolean;
  /** Both of its ends do, and its own row survives the edges layer's fold. */
  readonly edgeSurvives: (edge: NetworkEdge) => boolean;
}

export function useReading(props: VizNetworkProps): NetworkReading {
  const { selection, edgeSelection, width = 420, height = 340 } = props;
  const finds = Boolean(props.layout);
  const nodes = useMemo(() => (finds ? props.nodes : props.nodes.filter(placedNode)), [finds, props.nodes]);
  const edges = useMemo(() => (finds ? props.edges : props.edges.filter(placedEdge)), [finds, props.edges]);

  // THE WALK ALREADY LANDED reads back off the fold: its `ids` are the ANSWER a
  // gesture recorded, so the ego net on screen is the one that walk found and
  // not the one today's rows would give (contract/selection.ts,
  // `selfSelectedNeighbourhood`).
  const walked = useMemo(() => (selection === undefined ? null : selfSelectedNeighbourhood(selection)), [selection]);
  const walkedHere = useMemo(() => (walked === null ? null : walkedNodes(walked, props.nodes)), [walked, props.nodes]);
  const reached = walkedHere?.reached ?? null;

  // WHY the walk is taken OUT of the row predicate: it is a clause over the
  // EDGES table — "both endpoints in the set" — and a node row carries no
  // endpoint column, so folding it in would judge every node against columns it
  // does not have and dim the whole frame. The nodes READ the set instead
  // (`reached` above); the links are narrowed by the host, which owns the rows.
  const bright = useBrightPredicate(useMemo(() => withoutWalks(selection), [selection]));
  // THE EDGES' OWN FOLD (protocol 1.8), judged on the edge rows. No `withoutWalks` here: the
  // walk is a clause over THESE rows' columns, and on this fold it is the SELF clause
  // (`brightPredicate` skips it) — a walk that reached here from another frame is a
  // judgement the edge rows can answer. `null` for a 1.7 host, and then no row is asked.
  const edgeBright = useBrightPredicate(edgeSelection);
  const set = selectedSet(undefined, selection);
  const drawnSet = setAsDrawn(set, props.nodes.map(({ id, cell }) => ({ name: id, cell })));

  // The frame is render-INVARIANT — it depends on the rows and the box, never
  // on the hover — so it is derived once and not on every pointer crossing.
  // …which is why a given domain enters the memo as its four NUMBERS and not as the prop: a host folds a
  // FRESH `{x, y}` object at every update, so a dependency on its identity would recompute the frame on
  // every pointer crossing — exactly what the line above says this does not do.
  const [dx0, dx1] = [props.domain?.x?.[0], props.domain?.x?.[1]];
  const [dy0, dy1] = [props.domain?.y?.[0], props.domain?.y?.[1]];
  const frame = useMemo(() => frameOf(nodes, edges, width, height, props.domain), [nodes, edges, width, height, dx0, dx1, dy0, dy1]);

  /**
   * Each node folded through the clause predicates ONCE. WHY a map and not a
   * call per reader: an edge asks about both of its ends, so a hub of degree
   * 500 would have its row folded 501 times for an answer that cannot differ.
   * `?? true` keeps today's law — an endpoint the frame does not carry, or a
   * node with no row, is no evidence to dim by. The ego set is folded in HERE
   * and not at the node mark, so a link is as bright as its two ends by the
   * same answer the nodes are.
   */
  const brightById = useMemo(
    () => new Map(nodes.map((n) => [n.id, (bright && n.row ? bright(n.row) : true) && (reached === null || reached.has(n.id))] as const)),
    [nodes, bright, reached],
  );
  const nodeSurvives = (id: string): boolean => brightById.get(id) ?? true;
  const edgeSurvives = (edge: NetworkEdge): boolean =>
    // no fold, or no row, is no evidence — the link stays bright (the `nodeSurvives` rule, on the other table)
    nodeSurvives(edge.source) && nodeSurvives(edge.target) && (edgeBright === null || edge.row === undefined || edgeBright(edge.row));

  return { nodes, edges, frame, set, drawnSet, walked, reached, seed: walkedHere?.seed ?? null, nodeSurvives, edgeSurvives };
}
