/** The cases the design names for drawing and pressing, one by one, through the one door. */
import { describe, expect, it } from 'vitest';
import { networkOfPairs } from './network.fixture.js';
import { networkPicture } from './picture.js';
import type { PlacedShape } from './types.js';

const circle = (x: number, y: number, r = 10): PlacedShape => ({ x, y, r });
const box = (x: number, y: number, width = 120, height = 40): PlacedShape => ({ x, y, width, height });
const NOTHING = { nodesWithoutPlace: 0, nodesOverlapping: 0, edgesWithoutPlace: 0, edgesWithoutRoom: 0, edgesBehindNodes: 'not checked' };

describe('what is drawn', () => {
  it('is nothing for a network with no rows', () => {
    const { nodes, edges, counts, markAt } = networkPicture(networkOfPairs(0, []), [], { around: true });
    expect([nodes, edges, counts]).toEqual([[], [], { ...NOTHING, edgesBehindNodes: 0 }]);
    expect(markAt({ x: 0, y: 0 }, 14)).toBeUndefined();
  });

  it('carries each node with its key, its row, its shape and its edges, and falsy keys are ordinary', () => {
    const network = { directed: true, nodes: [0, '', false].map((key, i) => ({ key, row: i + 5 })), edges: [{ row: 3, source: 0, target: 1 }, { row: 4, source: 0, target: 0 }, { row: 9, source: 2, target: 0, key: 'step 9' }] };
    const { nodes, edges } = networkPicture(network, [circle(0, 0), box(200, 0), circle(0, 200)]);
    expect(nodes).toEqual([
      { node: 0, key: 0, row: 5, x: 0, y: 0, r: 10, edgeCount: 3, edgesIn: 2, edgesOut: 2 },
      { node: 1, key: '', row: 6, x: 200, y: 0, width: 120, height: 40, edgeCount: 1, edgesIn: 1, edgesOut: 0 },
      { node: 2, key: false, row: 7, x: 0, y: 200, r: 10, edgeCount: 1, edgesIn: 0, edgesOut: 1 },
    ]);
    expect(edges.map(({ edge, row, source, target, arrow }) => [edge, row, source, target, arrow!.length])).toEqual([[0, 3, 0, 1, 3], [1, 4, 0, 0, 3], [2, 9, 2, 0, 3]]);
    expect(edges.map((edge) => ('key' in edge ? edge.key : 'none'))).toEqual(['none', 'none', 'step 9']);
  });

  it('claims no way in or out, and no arrowhead, when the network has no direction', () => {
    const { nodes, edges } = networkPicture(networkOfPairs(2, [[1, 0], [0, 0]], false), [circle(0, 0), circle(100, 0)]);
    expect(nodes.map(({ edgeCount }) => edgeCount)).toEqual([2, 1]);
    for (const thing of [...nodes, ...edges]) for (const name of ['edgesIn', 'edgesOut', 'arrow']) expect(name in thing).toBe(false);
  });

  it('leaves out a node with no place, and its edges, and counts both', () => {
    const { nodes, edges, counts } = networkPicture(networkOfPairs(4, [[0, 1], [1, 2], [2, 2], [0, 2]]), [circle(0, 0), circle(100, 0), undefined, null]);
    expect([nodes.length, edges.map(({ edge }) => edge)]).toEqual([2, [0]]);
    expect(counts).toEqual({ ...NOTHING, nodesWithoutPlace: 2, edgesWithoutPlace: 3 });
    expect(nodes[1]).toMatchObject({ edgesIn: 1, edgesOut: 1 }); // the network's edges, drawn or not
  });

  it('refuses a list of places that does not match the nodes', () => {
    for (const places of [[], [circle(0, 0)], [circle(0, 0), circle(1, 1), circle(2, 2)]]) {
      expect(() => networkPicture(networkOfPairs(2, []), places)).toThrow(`2 nodes and ${places.length} places`);
    }
  });

  it('answers for every place it accepts, out to the limit', () => {
    const far = 1e9 - 510;
    const corners = [circle(-far, -far), circle(-far, -far + 60), box(far, far, 20, 20), circle(far, far - 60), { x: 0, y: 0, width: 1.9e9, height: 5 }, { x: 0, y: 0, width: 5, height: 1.9e9 }];
    const pairs = [...Array.from({ length: 40 }, (_, i): [number, number] => (i % 2 ? [0, 1] : [1, 0])), ...Array.from({ length: 40 }, (): [number, number] => [2, 2]), [3, 2], [0, 2], [3, 1]] as [number, number][];
    for (const around of [false, true]) {
      const { nodes, edges, markAt } = networkPicture(networkOfPairs(6, pairs), corners, { around });
      for (const { x, y, node } of nodes.slice(0, 4)) expect(markAt({ x, y }, 6)).toEqual({ node });
      for (const { middle } of edges) expect(markAt(middle, 6)).toBeDefined();
    }
  });

  it('counts nodes that touch, overlap or share one place, and lines with no room, and draws the rest', () => {
    const places = [circle(0, 0), circle(20, 0), circle(100, 0), circle(110, 0), circle(200, 0), circle(200, 0)];
    const { edges, counts } = networkPicture(networkOfPairs(6, [[0, 1], [2, 3], [4, 5], [1, 2]]), places);
    expect(edges.map(({ edge }) => edge)).toEqual([3]);
    expect(counts).toEqual({ ...NOTHING, nodesOverlapping: 4, edgesWithoutRoom: 3 });
  });
});

describe('edges between one pair', () => {
  it.each([2, 3, 12, 40])('%i of them part, stay within the spread and can each be pressed', (count) => {
    for (const mixed of [false, true]) for (const [a, b] of [[box(0, 0), box(400, 0)], [circle(0, 0, 4), circle(130, 90, 4)]]) {
      const { edges, markAt } = networkPicture(networkOfPairs(2, Array.from({ length: count }, (_, i) => (mixed && i % 3 ? [1, 0] : [0, 1]))), [a!, b!]);
      expect(edges).toHaveLength(count);
      for (const { edge, middle } of edges) expect(markAt(middle, 14)).toEqual({ edge });
      const [first, last] = [edges[0]!.middle, edges.at(-1)!.middle];
      const widest = Math.max(...edges.map(({ middle }) => Math.max(Math.hypot(middle.x - first.x, middle.y - first.y), Math.hypot(middle.x - last.x, middle.y - last.y))));
      expect(widest).toBeGreaterThan(Math.min(22, 132 / count) * (count - 1)); // a line passes at least its bow off
      expect(widest).toBeLessThan(264); // and less than twice as much
    }
  });

  it('gives each of three thousand a path of its own', () => {
    const { edges } = networkPicture(networkOfPairs(2, Array.from({ length: 3000 }, () => [0, 1])), [circle(0, 0), circle(200, 0)]);
    expect(new Set(edges.map(({ path }) => path)).size).toBe(3000);
  });

  it('draws three edges to itself as loops of three sizes, each with room to press', () => {
    const { nodes, edges, markAt } = networkPicture(networkOfPairs(1, [[0, 0], [0, 0], [0, 0]]), [box(0, 0)]);
    expect(nodes[0]).toMatchObject({ edgeCount: 3, edgesIn: 3, edgesOut: 3 });
    for (const { edge, middle } of edges) expect(markAt(middle, 6)).toEqual({ edge });
    const out = edges.map(({ middle }) => middle.x);
    expect(out[1]! - out[0]!).toBeGreaterThan(6);
    expect(out[2]! - out[1]!).toBeCloseTo(out[1]! - out[0]!, 9);
  });
});

describe('going around', () => {
  const inTheWay = [circle(0, 0), circle(400, 0), box(200, 0)];

  it('leads a line around a node in its way, and only when asked', () => {
    const network = networkOfPairs(3, [[0, 1]]);
    const straight = networkPicture(network, inTheWay), led = networkPicture(network, inTheWay, { around: true });
    expect(straight.edges[0]!.path).toBe('M10,0L390,0');
    expect(straight.counts.edgesBehindNodes).toBe('not checked');
    expect(led.counts.edgesBehindNodes).toBe(0);
    expect(led.edges[0]!.middle.x).toBe(200);
    expect(led.edges[0]!.middle.y).toBeCloseTo(46.01, 2); // the second step to the right: the first runs too close to the box
  });

  it('keeps a two-way pair on its own sides, and runs each edge from its source', () => {
    const [there, back] = [[0, 1], [1, 0]] as const;
    for (const pairs of [[there, back], [back, there]]) {
      const { edges } = networkPicture(networkOfPairs(3, pairs), inTheWay, { around: true });
      expect(edges.map(({ middle }) => Math.round(middle.y))).toEqual(pairs.map((pair) => (pair === there ? 35 : -35)));
      expect(edges.map(({ points }) => points[0]!.x < 200)).toEqual(pairs.map((pair) => pair === there));
      expect(edges.map(({ arrow }) => arrow![0]!.x < 200)).toEqual(pairs.map((pair) => pair === back));
    }
  });

  it('leaves the clear line of a two-way pair where it was, and leads the other on its own side', () => {
    const network = networkOfPairs(3, [[0, 1], [1, 0]]), places = [circle(0, 0), circle(400, 0), box(200, -20, 60, 30)];
    const straight = networkPicture(network, places).edges, led = networkPicture(network, places, { around: true });
    expect(led.edges[0]).toEqual(straight[0]);
    expect(led.edges[1]!.middle.y).toBeLessThan(-39);
    expect(led.counts.edgesBehindNodes).toBe(0);
  });

  it('crosses to the other side when only that one is clear, past the line that is there', () => {
    const network = networkOfPairs(3, [[0, 1], [1, 0]]), places = [circle(0, 0), circle(400, 0), box(200, -300, 60, 602)];
    const { edges: [there, back], counts } = networkPicture(network, places, { around: true });
    expect(there!.path).toBe(networkPicture(network, places).edges[0]!.path);
    expect(back!.middle.y).toBeGreaterThan(there!.middle.y + 15);
    expect(back!.arrow![0]!.x).toBeLessThan(200); // its arrowhead still says which way it runs
    expect(counts.edgesBehindNodes).toBe(0);
  });

  it('takes the way behind the fewest nodes when nothing clears, and counts it', () => {
    const wall = [circle(0, 0), circle(400, 0), box(200, 0, 40, 900), box(260, 0, 20, 60)];
    const { edges, counts } = networkPicture(networkOfPairs(4, [[0, 1]]), wall, { around: true });
    expect(counts.edgesBehindNodes).toBe(1);
    expect(Math.abs(edges[0]!.middle.y)).toBeGreaterThan(30); // clear of the small box at least
  });

  it('does not lead a loop around, and says when it runs behind a node', () => {
    const { counts } = networkPicture(networkOfPairs(2, [[0, 0], [1, 1]]), [circle(0, 0), circle(25, -25, 8)], { around: true });
    expect(counts.edgesBehindNodes).toBe(1);
  });

  it('leads a bundle that stands closer as far out as any other', () => {
    // The two boxes are so near that the pair stands at a quarter of its usual bow. The circles leave no way before a bow of 99 px.
    const places = [box(0, 0), box(40, 50), circle(40, 40, 20), circle(-80, 30, 30), circle(0, 0, 30)];
    const network = networkOfPairs(5, [[0, 1], [1, 0]]);
    expect(networkPicture(network, places, { around: true }).counts.edgesBehindNodes).toBe(0);
  });

  it('leaves out the edges it finds no room for', () => {
    const { edges, counts } = networkPicture(networkOfPairs(2, [[0, 1], [0, 1]]), [circle(0, 0, 900), circle(0, 5, 900)], { around: true });
    expect([edges.length, counts.edgesWithoutRoom, counts.edgesBehindNodes]).toEqual([0, 2, 0]);
  });
});
