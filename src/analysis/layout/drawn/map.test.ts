/** From sizes and edges to a map in pixels, or to the sentence a chart shows instead. */
import { describe, expect, it } from 'vitest';
import { networkPicture } from '../../../network/picture/picture.js';
import { LayoutError } from '../contract.js';
import { grid } from '../grid.js';
import { layered } from '../layered.js';
import { randomNetworks } from '../networks.fixture.js';
import { NODE_GAP } from '../sizes.js';
import type { LayoutInput, NetworkLayout, NodePlace } from '../slot.js';
import { stress } from '../stress.js';
import { MAP_SIDE_LIMIT, networkMap, type PlacedMap } from './map.js';
import { stressInPixels } from './stressInPixels.js';

const box = { width: 100, height: 40 };
const shelves: LayoutInput = { nodes: [box, box, box], edges: [{ source: 0, target: 1 }, { source: 1, target: 2 }], directed: true };
const answering = (answer: unknown): NetworkLayout => ({ name: 'shelf', place: () => answer as NodePlace[] });
const map = (answer: PlacedMap | { readonly rejected: string }): PlacedMap => {
  if ('rejected' in answer) throw new Error(answer.rejected);
  return answer;
};
const networks = randomNetworks(150);

describe('every layout of the library, over random networks', () => {
  it.each([stressInPixels, layered, grid])('$name answers a map that holds every box whole, and parts them all', (layout) => {
    for (const network of networks) {
      const before = structuredClone(network);
      const { width, height, places } = map(networkMap(layout, network));
      expect(places).toHaveLength(network.nodes.length);
      const sides = places.map((place, i) => {
        const { width: w, height: h } = network.nodes[i]!;
        return { left: place!.x - w / 2, right: place!.x + w / 2, top: place!.y - h / 2, bottom: place!.y + h / 2 };
      });
      if (sides.length > 0) {
        expect(Math.min(...sides.map((s) => s.left))).toBeCloseTo(0, 6);
        expect(Math.min(...sides.map((s) => s.top))).toBeCloseTo(0, 6);
        expect(Math.max(...sides.map((s) => s.right))).toBeCloseTo(width, 6);
        expect(Math.max(...sides.map((s) => s.bottom))).toBeCloseTo(height, 6);
      }
      const drawn = { directed: network.directed, nodes: network.nodes.map((_, row) => ({ key: `item ${row}`, row })), edges: network.edges.map((edge, row) => ({ row, ...edge })) };
      const { counts } = networkPicture(drawn, places.map((place, i) => place && { ...place, ...network.nodes[i]! }));
      expect(counts).toMatchObject({ nodesWithoutPlace: 0, nodesOverlapping: 0, edgesWithoutPlace: 0, edgesWithoutRoom: 0 });
      expect(networkMap(layout, network)).toEqual({ width, height, places });
      expect(network).toEqual(before);
    }
  });
});

describe('stress in pixels', () => {
  it('keeps the shape stress found: one length for a step, across and down', () => {
    for (const network of networks.filter(({ nodes }) => nodes.length > 1)) {
      const steps = stress.place(network) as { x: number; y: number }[];
      const pixels = stressInPixels.place(network) as { x: number; y: number }[];
      const far = steps.reduce((best, { x }, i) => (Math.abs(x) > Math.abs(steps[best]!.x) ? i : best), 0);
      const step = pixels[far]!.x / steps[far]!.x;
      const usual = NODE_GAP + Math.max(...network.nodes.flatMap(({ width, height }) => [width, height]));
      expect(step).toBeGreaterThan(usual - 2);
      const off = 1 + 1 / Math.abs(steps[far]!.x) * Math.max(...steps.flatMap(({ x, y }) => [Math.abs(x), Math.abs(y)]));
      pixels.forEach(({ x, y }, i) => {
        expect(Math.abs(x - steps[i]!.x * step)).toBeLessThan(off);
        expect(Math.abs(y - steps[i]!.y * step)).toBeLessThan(off);
        expect([x, y].every(Number.isInteger)).toBe(true);
      });
    }
  });

  it('leaves a gap between every two boxes, and stretches a step no further than that takes', () => {
    let stretched = 0;
    for (const { nodes, edges, directed } of networks.filter((network) => network.nodes.length > 1)) {
      const steps = stress.place({ nodes, edges, directed }) as { x: number; y: number }[];
      const pixels = stressInPixels.place({ nodes, edges, directed }) as { x: number; y: number }[];
      const gaps = pixels.flatMap((a, i) => pixels.slice(0, i).map((b, j) => Math.max(
        Math.abs(a.x - b.x) - (nodes[i]!.width + nodes[j]!.width) / 2,
        Math.abs(a.y - b.y) - (nodes[i]!.height + nodes[j]!.height) / 2,
      )));
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(NODE_GAP - 1); // whole pixels take up to one
      const wide = (places: readonly { x: number }[]) => Math.max(...places.map(({ x }) => x)) - Math.min(...places.map(({ x }) => x));
      const usual = NODE_GAP + Math.max(...nodes.flatMap(({ width, height }) => [width, height]));
      if (wide(pixels) / wide(steps) < usual * 1.05) continue;
      stretched += 1;
      expect(Math.min(...gaps)).toBeLessThanOrEqual(NODE_GAP + 1);
    }
    expect(stretched).toBeGreaterThan(20);
  });

  it('stops stretching at ten steps, so two nodes in nearly one place do not push the rest out of sight', () => {
    const nodes = Array.from({ length: 200 }, () => box);
    const edges = nodes.slice(1).map((_, i) => ({ source: 0, target: i + 1 })); // a star: many leaves share the ring
    const steps = stress.place({ nodes, edges, directed: false }) as { x: number; y: number }[];
    const pixels = stressInPixels.place({ nodes, edges, directed: false }) as { x: number; y: number }[];
    const far = steps.reduce((best, { x }, i) => (Math.abs(x) > Math.abs(steps[best]!.x) ? i : best), 0);
    expect(pixels[far]!.x / steps[far]!.x).toBeCloseTo((box.width + NODE_GAP) * 10, 0);
  });
});

describe('stress, where a map gets too large', () => {
  // a long chain, and a crowd on its first node that asks for a long step; the order of the nodes turns the map
  it.each([['high', 1], ['wide', 3]])('stretches a %s map no further than one may be', (_, stride) => {
    const id = (i: number) => (i * stride) % 760;
    const nodes = Array.from({ length: 760 }, () => ({ width: 168, height: 62 }));
    const edges = nodes.slice(1).map((__, i) => ({ source: id(i < 699 ? i : 0), target: id(i + 1) }));
    const { width, height } = map(networkMap(stressInPixels, { nodes, edges, directed: false }));
    expect(width > height).toBe(stride === 3);
    expect(Math.max(width, height)).toBeLessThanOrEqual(MAP_SIDE_LIMIT);
    expect(Math.max(width, height)).toBeGreaterThan(MAP_SIDE_LIMIT - 200);
  });

  it('leaves room for the rounding, also where a side is no whole number', () => {
    const id = (i: number) => (i * 7) % 761;
    const nodes = Array.from({ length: 761 }, () => ({ width: 168.1, height: 62 }));
    const edges = nodes.slice(1).map((_, i) => ({ source: id(i < 699 ? i : 0), target: id(i + 1) }));
    expect(map(networkMap(stressInPixels, { nodes, edges, directed: false })).width).toBeGreaterThan(MAP_SIDE_LIMIT - 2);
  });

  it('has no place to find for no node', () => {
    expect(stressInPixels.place({ nodes: [], edges: [], directed: false })).toEqual([]);
  });

  it('is refused when its usual step does not fit, and never drawn with a shorter one', () => {
    const wide = { width: 900_000, height: 40 };
    expect(networkMap(stressInPixels, { nodes: [wide, wide], edges: [{ source: 0, target: 1 }], directed: false })).toEqual({ rejected: expect.stringMatching(/^the layout "stress" makes a map of .* the longest side one may have is 1000000/) });
  });
});

describe('a layout of the host', () => {
  it('is handed copies and empty options, and its map begins at 0, 0', () => {
    let handed: LayoutInput | undefined;
    const greedy: NetworkLayout = {
      name: 'greedy',
      place(input) {
        handed = structuredClone(input);
        const places = input.nodes.map((_, i) => ({ x: -500 + i * 200, y: 70 }));
        for (const one of [...input.nodes, ...input.edges]) Object.assign(one, { width: 0, source: 9 });
        (input.edges as unknown[]).length = 0;
        return places;
      },
    };
    const input = { ...shelves, edges: shelves.edges.map((edge) => ({ ...edge, row: 'kept out' })) };
    const before = structuredClone(input);
    const answer = networkMap(greedy, input);
    expect(input).toEqual(before);
    expect(handed).toEqual({ ...shelves, options: {} });
    expect(answer).toEqual({ width: 500, height: 40, places: [{ x: 50, y: 20 }, { x: 250, y: 20 }, { x: 450, y: 20 }] });
  });

  it('measures the map from the boxes, and leaves out a node it has no place for', () => {
    expect(networkMap(answering([{ x: -500, y: 70 }, null, { x: -300, y: 90 }]), shelves)).toEqual({ width: 300, height: 60, places: [{ x: 50, y: 20 }, null, { x: 250, y: 40 }] });
    expect(networkMap(answering([null, null, null]), shelves)).toEqual({ width: 0, height: 0, places: [null, null, null] });
  });

  it.each([
    ['throws', { name: 'shelf', place: () => { throw new TypeError('no room left'); } }, 'the layout "shelf" stopped: no room left'],
    ['refuses in its own words', { name: 'shelf', place: () => { throw new LayoutError('one shelf only'); } }, 'one shelf only'],
    ['answers too few', answering([{ x: 0, y: 0 }]), 'the layout "shelf" must answer one place per node; nodes: 3, places answered: 1'],
    ['answers no number', answering([{ x: 0, y: 0 }, { x: Number.NaN, y: 0 }, null]), 'the layout "shelf" must place a node at { x, y }, two finite numbers, or answer null; it answered { x: NaN, y: 0 } for node 1'],
    ['answers a promise', answering(Promise.resolve([])), 'the layout "shelf" must answer a list with one place per node, and answered an object'],
    ['throws null when its answer is read', { name: 'shelf', place: () => [null, null, { get x() { throw null; } }] }, 'the layout "shelf" stopped: null'],
    ['answers too far apart', answering([{ x: 0, y: 0 }, { x: 0, y: 2_000_000 }, null]), 'the layout "shelf" makes a map of 100 by 2000040 pixels, and the longest side one may have is 1000000; show fewer nodes, or use another layout'],
    ['answers past every number', answering([{ x: -1.7e308, y: 0 }, { x: 1.7e308, y: 0 }, null]), 'the layout "shelf" makes a map of Infinity by 40 pixels, and the longest side one may have is 1000000; show fewer nodes, or use another layout'],
  ])('that %s is refused in words', (_, layout, rejected) => {
    expect(networkMap(layout as NetworkLayout, shelves)).toEqual({ rejected });
  });

  it('may fill the longest side to the last pixel', () => {
    const wide = (x: number) => networkMap(answering([{ x: 0, y: 0 }, { x, y: 0 }, null]), shelves);
    expect(wide(MAP_SIDE_LIMIT - 100)).toMatchObject({ width: MAP_SIDE_LIMIT });
    expect(wide(MAP_SIDE_LIMIT - 99)).toHaveProperty('rejected');
  });

  it.each([[Number.NaN, 5], [-5, 5], [0, 5], [5, Infinity], [5, 2_000_000]])('is not asked about a node of %d by %d, and the size is blamed', (width, height) => {
    const rejected = (at: number) => ({ rejected: `node ${at} is ${width} by ${height} pixels, and each side must be above 0 and at most 1000000` });
    const never: NetworkLayout = { name: 'never', place: () => { throw new Error('asked'); } };
    expect(networkMap(never, { nodes: [{ width, height }], edges: [], directed: false })).toEqual(rejected(0));
    expect(networkMap(never, { nodes: [box, { width, height }, box], edges: [], directed: false })).toEqual(rejected(1));
  });

  it('draws one node of any size it takes', () => {
    expect(networkMap(answering([]), { nodes: [{ width: MAP_SIDE_LIMIT, height: 5 }], edges: [], directed: false })).toMatchObject({ width: MAP_SIDE_LIMIT, height: 5 });
  });

  it('is not asked for fewer than two nodes: none is an empty map, and one is always drawn', () => {
    const never: NetworkLayout = { name: 'never', place: () => { throw new Error('asked'); } };
    expect(networkMap(never, { nodes: [], edges: [], directed: false })).toEqual({ width: 0, height: 0, places: [] });
    expect(networkMap(never, { nodes: [box], edges: [{ source: 0, target: 0 }], directed: false })).toEqual({ width: 100, height: 40, places: [{ x: 50, y: 20 }] });
  });
});

describe('what is no layout', () => {
  it.each([undefined, null, 7, 'layered', {}, { name: 'shelf' }, { place: () => [] }, { get name(): string { throw new Error('no name'); }, place: () => [] }])('is refused, and the sentence says where to find one', (layout) => {
    expect(networkMap(layout as never, shelves)).toEqual({ rejected: 'a layout is an object with a "name" and a function "place", such as layered, grid or stress from "vizfootprint/analysis"' });
  });
});
