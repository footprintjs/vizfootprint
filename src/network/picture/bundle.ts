/** HOW EDGES BETWEEN THE SAME TWO NODES PART. A slot is a side step of the bundle: 0 is straight, 1 is one step to the right. */
import type { EdgeEntry } from '../network.js';
import type { NetworkShape } from './types.js';

/** The edges between one pair of nodes, `a` the one that comes first in `nodes`. For an edge to itself they are the same. */
export interface Bundle {
  readonly a: number;
  readonly b: number;
  /** Positions in `edges`, in their order. */
  readonly edges: readonly number[];
}

const SPREAD = 132; // px between the bows of the outermost lines of a bundle, at most

/** The end a line runs from. Without a direction it is the node that comes first in `nodes`, whichever end the row names first. */
export const startOf = (directed: boolean, { source, target }: EdgeEntry): 'source' | 'target' => (directed || source <= target ? 'source' : 'target');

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

/** Edges of a bundle that run the same way or share its sides: where each one belongs, and the sides it looks on first, 1 for right. */
export interface Lane {
  readonly edges: readonly number[];
  readonly slots: readonly number[];
  readonly sides: readonly (1 | -1)[];
}

/**
 * The lanes of a bundle, seen from `a` to `b`. When the edges run both ways, each way has the side on its own right hand.
 * When they all run one way they part evenly, and both sides are open.
 */
export function lanesOf({ a, edges }: Bundle, { directed, edges: all }: NetworkShape): Lane[] {
  const leaves = (i: number) => all[i]![startOf(directed, all[i]!)] === a;
  const [there, back] = [edges.filter(leaves), edges.filter((i) => !leaves(i))];
  if (!there.length || !back.length) return [{ edges, slots: edges.map((_, i) => i - (edges.length - 1) / 2), sides: [1, -1] }];
  return [
    { edges: there, slots: there.map((_, i) => i + 0.5), sides: [1] },
    { edges: back, slots: back.map((_, i) => -i - 0.5), sides: [-1] },
  ];
}
