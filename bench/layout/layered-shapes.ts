/**
 * THE SHAPES `layered` IS TIMED ON. Each maker takes the steps it should cost
 * (one for each node, one for each layer an edge goes down) and gives the
 * network that comes closest, so shapes of one size can be compared.
 */
import { mulberry32 } from './gen.js';

export interface Shape {
  readonly nodes: number;
  readonly edges: readonly (readonly [number, number])[];
}

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** Nodes with no edges: only the block is worked out. */
const lone = (steps: number): Shape => ({ nodes: steps, edges: [] });

/** One line: as many layers as nodes, one node in each. */
const line = (steps: number): Shape => {
  const nodes = Math.round(steps / 2);
  return { nodes, edges: range(nodes - 1).map((v) => [v, v + 1] as const) };
};

/** Two layers, every node of the first tied to every node of the second. */
const dense = (steps: number): Shape => {
  const side = Math.round(Math.sqrt(steps));
  return { nodes: 2 * side, edges: range(side * side).map((i) => [i % side, side + Math.floor(i / side)] as const) };
};

/** One line of 100 nodes, and edges from its first half to its second half: nearly every step is a stand-in. */
const longEdges = (steps: number): Shape => {
  const nodes = 100;
  const edges: (readonly [number, number])[] = range(nodes - 1).map((v) => [v, v + 1] as const);
  let cost = 2 * nodes;
  // each pair once, the longest first: 0 > 99, 1 > 99, 0 > 98, ...
  for (let span = nodes - 1; span > 1; span -= 1) {
    for (let at = 0; at + span < nodes && cost < steps; at += 1) {
      edges.push([at, at + span]);
      cost += span;
    }
  }
  return { nodes, edges };
};

/** Two crowds ten layers apart, every node of one tied to every node of the other: few layers, thousands of stand-ins in each. */
const wide = (steps: number): Shape => {
  const [apart, side] = [10, Math.round(Math.sqrt(steps / 10))];
  const first = 2 * side;
  // the line of nodes that holds the two crowds ten layers apart
  const spine = range(apart - 2).map((i) => [first + i, first + i + 1] as const);
  return { nodes: first + apart - 1, edges: [...range(side).map((v) => [v, first] as const), ...spine, ...range(side).map((v) => [first + apart - 2, side + v] as const), ...range(side * side).map((i) => [i % side, side + Math.floor(i / side)] as const)] };
};

/** One and a half edges a node, thrown at random: circles, long edges and several pieces at once. */
const random = (steps: number): Shape => {
  // the cost of a random network grows faster than its nodes; this fits the sizes measured here
  const nodes = Math.round(4.6 * Math.sqrt(steps));
  const next = mulberry32(42);
  const pick = () => Math.floor(next() * nodes);
  return { nodes, edges: range(Math.round(nodes * 1.5)).map(() => [pick(), pick()] as const) };
};

export const SHAPES: Readonly<Record<string, (steps: number) => Shape>> = { lone, line, dense, 'long edges': longEdges, wide, random };
