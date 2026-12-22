import { describe, expect, it } from 'vitest';
import { LayoutError } from './contract.js';
import { LAYERED_STEP_CAP, layered, stepsOf } from './layered.js';
import { crossingsOf } from './layered/crossings.js';
import { downwardOf } from './layered/downward.js';
import { lanesOf } from './layered/lanes.js';
import { orderOf } from './layered/order.js';
import { piecesOf } from './layered/pieces.js';
import { ranksOf } from './layered/ranks.js';
import { randomNetworks } from './networks.fixture.js';
import { RECORDED_MAPS } from './recorded.fixture.js';
import { placesOf, type LayoutInput } from './slot.js';

type Edge = readonly [number, number];
const NETWORKS = randomNetworks(400);
const boxes = (n: number) => Array.from({ length: n }, () => ({ width: 100, height: 40 }));
const input = (n: number, edges: readonly Edge[]): LayoutInput => ({ nodes: boxes(n), edges: edges.map(([source, target]) => ({ source, target })), directed: true });
const pairsOf = ({ edges }: LayoutInput): Edge[] => edges.map(({ source, target }) => [source, target]);
const place = (network: LayoutInput) => placesOf(layered, network).map((at) => [at!.x, at!.y] as const);

/** Every node one can come to from `start`, following the edges. */
function reached(start: number, edges: readonly Edge[]): ReadonlySet<number> {
  const seen = new Set([start]);
  for (const v of seen) for (const [a, b] of edges) if (a === v) seen.add(b);
  return seen;
}

/** The four sides of each node, and of a group of them. */
const sidesOf = ({ nodes }: LayoutInput, places: readonly (readonly [number, number])[], of: readonly number[]) => ({
  left: Math.min(...of.map((v) => places[v]![0] - nodes[v]!.width / 2)),
  right: Math.max(...of.map((v) => places[v]![0] + nodes[v]!.width / 2)),
  top: Math.min(...of.map((v) => places[v]![1] - nodes[v]!.height / 2)),
  bottom: Math.max(...of.map((v) => places[v]![1] + nodes[v]!.height / 2)),
});
type Sides = ReturnType<typeof sidesOf>;
const apart = (a: Sides, b: Sides) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

/** What makes a map legal, whatever the order of its edge rows. */
function expectLegal(network: LayoutInput, places: readonly (readonly [number, number])[]): void {
  const { nodes } = network, edges = pairsOf(network);
  const each = nodes.map((_, v) => sidesOf(network, places, [v]));
  each.forEach((a, i) => each.slice(0, i).forEach((b) => expect(apart(a, b), 'two nodes overlap').toBe(true)));
  const pieces = piecesOf(downwardOf(nodes.length, edges)).map((piece) => sidesOf(network, places, piece));
  pieces.forEach((a, i) => pieces.slice(0, i).forEach((b) => expect(apart(a, b), 'two pieces overlap').toBe(true)));
  for (const [a, b] of edges) {
    if (a === b) continue;
    const [from, to] = [each[a]!, each[b]!];
    if (from.bottom < to.top) continue; // it goes down, all of the way
    expect(to.bottom, 'an edge runs along a layer').toBeLessThan(from.top);
    expect(reached(b, edges).has(a), 'an edge that closes no circle points up').toBe(true);
  }
}

describe('layered', () => {
  it('for random networks: no two nodes and no two pieces overlap, and only an edge of a circle points up', () => {
    for (const network of NETWORKS) expectLegal(network, place(network));
  });

  it('gives the same rows the same bytes, and shuffled edges a legal map', () => {
    for (const network of NETWORKS.slice(0, 150)) {
      expect(JSON.stringify(place(structuredClone(network)))).toBe(JSON.stringify(place(network)));
      const shuffled = { ...network, edges: [...network.edges].reverse() };
      expectLegal(shuffled, place(shuffled));
    }
  });

  it('keeps every number it has recorded, since a replay lays the network out again', () => {
    for (const { edges, places } of RECORDED_MAPS) {
      const nodes = places.map(() => ({ width: 128, height: 48 }));
      expect(place({ ...input(places.length, edges), nodes })).toEqual(places);
    }
  });

  it('turns at least one edge of every circle and leaves the rest', () => {
    const up = (n: number, edges: readonly Edge[]) => {
      const places = place(input(n, edges));
      return edges.filter(([a, b]) => places[a]![1] > places[b]![1]);
    };
    expect(up(3, [[0, 1], [1, 2], [2, 0]])).toEqual([[2, 0]]);
    expect(up(4, [[0, 1], [1, 2], [2, 1], [2, 3]])).toEqual([[2, 1]]);
    expect(up(2, [[0, 1], [1, 0], [0, 0]])).toEqual([[1, 0]]);
  });

  it('places 0, 1 and 2 nodes', () => {
    expect(place(input(0, []))).toEqual([]);
    expect(place(input(1, []))).toEqual([[50, 20]]);
    expect(place(input(1, [[0, 0]]))).toEqual([[50, 20]]);
    expect(place(input(2, []))).toEqual([[50, 20], [198, 20]]);
    expect(place(input(2, [[1, 0]]))).toEqual([[50, 140], [50, 20]]);
  });

  it('sets a hundred nodes with no edges in a block and not in a line', () => {
    const places = place(input(100, []));
    const wide = Math.max(...places.map(([x]) => x));
    const tall = Math.max(...places.map(([, y]) => y));
    expect(new Set(places.map(([, y]) => y)).size).toBeGreaterThan(5);
    expect(wide / tall).toBeGreaterThan(0.5);
    expect(wide / tall).toBeLessThan(3);
  });

  it('stands a start right above its target, and gives a long edge room in every layer it passes', () => {
    // 0 > 1 > 2 > 3, with 4 > 3 beside it and 0 > 3 passing two layers
    const places = place(input(5, [[0, 1], [1, 2], [2, 3], [4, 3], [0, 3]]));
    expect(places[4]![1]).toBe(places[2]![1]);
    const lanes = lanesOf(boxes(5), [[1, 3], [2], [3], [], [3]], [0, 1, 2, 3, 2]);
    expect(lanes.layers).toEqual([[0], [1, 5], [2, 4, 6], [3]]);
    expect(lanes.down[5]).toEqual([6]);
    expect(lanes.up[3]).toEqual([6, 2, 4]);
  });

  it('leaves no layer empty', () => {
    for (const network of NETWORKS) {
      const below = downwardOf(network.nodes.length, pairsOf(network));
      const rank = ranksOf(below);
      for (const piece of piecesOf(below)) {
        const used = new Set(piece.map((v) => rank[v]!));
        expect([...used].sort((a, b) => a - b)).toEqual([...used].map((_, i) => i));
      }
    }
  });

  it('counts crossings as every pair of ties does, and never keeps an order with more of them than it began with', () => {
    let fewer = 0;
    for (const network of NETWORKS) {
      const below = downwardOf(network.nodes.length, pairsOf(network));
      const lanes = lanesOf(network.nodes, below, ranksOf(below));
      const count = (layers: readonly (readonly number[])[]) => {
        const at: number[] = [];
        layers.forEach((layer) => layer.forEach((spot, i) => void (at[spot] = i)));
        const ties = layers.map((layer) => layer.flatMap((spot) => lanes.down[spot]!.map((to) => [at[spot]!, at[to]!] as const)));
        const pairs = ties.reduce((sum, own) => sum + own.reduce((n, a, i) => n + own.slice(0, i).filter((b) => (a[0] - b[0]) * (a[1] - b[1]) < 0).length, 0), 0);
        expect(crossingsOf(layers, lanes.down, at)).toBe(pairs);
        return pairs;
      };
      const [before, after] = [count(lanes.layers), count(orderOf(lanes))];
      expect(after).toBeLessThanOrEqual(before);
      if (after < before) fewer += 1;
    }
    expect(fewer).toBeGreaterThan(50);
  });

  it('keeps the best order it saw and not the last one', () => {
    // the last sweep over this one crosses two ties where the first order crossed one
    const below = downwardOf(5, [[0, 3], [1, 2], [2, 4], [0, 2], [1, 4], [1, 3]]);
    const lanes = lanesOf(boxes(5), below, ranksOf(below));
    const order = orderOf(lanes);
    const at: number[] = [];
    order.forEach((layer) => layer.forEach((spot, i) => void (at[spot] = i)));
    expect(crossingsOf(order, lanes.down, at)).toBeLessThanOrEqual(1);
  });

  it('begins at a node nothing points at, wherever its row is', () => {
    // 2 > 1 > 0 > 1: the way in decides which edge of the circle is turned
    const [bread, dough, flour] = place(input(3, [[2, 1], [1, 0], [0, 1]])).map(([, y]) => y);
    expect([flour, dough, bread]).toEqual([20, 140, 260]);
  });

  it('stands a node near the ones it is tied to', () => {
    const places = place(input(5, [[0, 1], [0, 2], [0, 3], [3, 4]]));
    const from = (v: number) => Math.abs(places[4]![0] - places[v]![0]);
    expect(from(3)).toBeLessThan(from(2));
    expect(from(3)).toBeLessThan(100);
  });

  it('gives a layer the height of its tallest node, and stands every other node in its middle', () => {
    const nodes = [{ width: 100, height: 300 }, { width: 100, height: 40 }, { width: 100, height: 40 }];
    expect(place({ ...input(3, [[0, 2], [1, 2]]), nodes }).map(([, y]) => y)).toEqual([150, 150, 400]);
  });

  it('sets the biggest piece first', () => {
    const [alone, first] = place(input(3, [[1, 2]]));
    expect(first).toEqual([50, 20]);
    expect(alone).toEqual([198, 20]);
  });

  it('refuses above its ceiling with the numbers and a way out that works', () => {
    // a line of 400 nodes, and from each node an edge to every node far below it
    const n = 400;
    const edges = Array.from({ length: n }, (_, v) => [v, v + 1] as const).slice(0, -1).concat(Array.from({ length: 200 }, (_, v) => Array.from({ length: 2 }, (__, k) => [v, v + 190 + k] as const)).flat());
    const below = downwardOf(n, edges);
    const steps = stepsOf({ below, rank: ranksOf(below) });
    expect(steps).toBeGreaterThan(LAYERED_STEP_CAP);
    expect(() => place(input(n, edges))).toThrow(new LayoutError(
      `the layout "layered" takes one step for each node and one for each layer an edge goes down: this network takes ${steps} steps and the ceiling is ${LAYERED_STEP_CAP}; filter the edges down, or use the layout "grid"`,
    ));
    expect(place(input(n, edges.slice(0, 500)))).toHaveLength(n);
  });

  it('walks a line of 20,000 nodes without a recursion', () => {
    const n = 20_000;
    expect(place(input(n, Array.from({ length: n - 1 }, (_, v) => [v, v + 1] as const)))[n - 1]![1]).toBe(120 * (n - 1) + 20);
  });
});
