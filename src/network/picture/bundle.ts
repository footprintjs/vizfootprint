/** HOW EDGES BETWEEN THE SAME TWO NODES PART. A slot is a side step of the bundle: 0 is straight, 1 is one step to the right. */
import type { NetworkShape } from './types.js';

/** The edges between one pair of nodes, `a` the one that comes first in `nodes`. For an edge to itself they are the same. */
export interface Bundle {
  readonly a: number;
  readonly b: number;
  /** Positions in `edges`, in their order. */
  readonly edges: readonly number[];
}

const SPREAD = 132; // px between the bows of the outermost lines of a bundle, at most

/** Every bundle whose two nodes are drawn, in the order of its first edge. */
export function bundlesOf({ nodes, edges }: NetworkShape, isPlaced: (node: number) => boolean): Bundle[] {
  const bundles = new Map<number, Bundle & { edges: number[] }>();
  edges.forEach(({ source, target }, i) => {
    if (!isPlaced(source) || !isPlaced(target)) return;
    const a = Math.min(source, target), b = Math.max(source, target), pair = a * nodes.length + b;
    const bundle = bundles.get(pair);
    if (bundle) bundle.edges.push(i);
    else bundles.set(pair, { a, b, edges: [i] });
  });
  return [...bundles.values()];
}

/** Px from one bow of a bundle to the next: `usual`, or less when that would pass the spread. */
export const stepOf = (count: number, usual: number): number => Math.min(usual, SPREAD / count);

/**
 * The slot of each edge, seen from `a` to `b`. When the edges point both ways, each keeps to its own right-hand side.
 * When they all point one way, or the network has no direction, they part evenly to both sides.
 */
export function slotsOf({ a, edges }: Bundle, network: NetworkShape): number[] {
  const leaves = edges.map((i) => !network.directed || network.edges[i]!.source === a);
  if (leaves.every((l) => l === leaves[0])) return edges.map((_, i) => i - (edges.length - 1) / 2);
  let right = 0.5, left = -0.5;
  return leaves.map((l) => (l ? right++ : left--));
}
