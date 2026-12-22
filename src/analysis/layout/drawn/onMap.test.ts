import { describe, expect, it } from 'vitest';
import { mapAt } from '../../../network/map.js';
import { answered, mapOf, THINGS, treeOfShop } from '../../../network/shop.fixture.js';
import { grid } from '../grid.js';
import { layered } from '../layered.js';
import type { NetworkLayout, NodeSize } from '../slot.js';
import type { PlacedMap } from './map.js';
import { placesOnMap, type MapPlacing, type MapShape } from './onMap.js';

const BOX: NodeSize = { width: 100, height: 40 };
const place = (map: MapShape, more: Partial<MapPlacing> = {}): PlacedMap => answered(placesOnMap(map, { size: { width: 600, height: 400 }, sizes: map.nodes.map(() => BOX), layout: layered, ...more }));
/** One node inside, and one mark beside for each `lines`: `in` counts the rows that come from it, `out` those that go to it. */
const star = (lines: readonly { readonly in?: number; readonly out?: number }[], directed = true): MapShape => ({
  directed,
  nodes: [{}, ...lines.map(() => ({ beside: true as const }))],
  edges: lines.flatMap((ways, at) => [
    ...(ways.in ? [{ source: at + 1, target: 0, rows: Array.from({ length: ways.in }, (_, row) => row) }] : []),
    ...(ways.out ? [{ source: 0, target: at + 1, rows: Array.from({ length: ways.out }, (_, row) => row) }] : []),
  ]),
});
const sides = ({ height, places }: PlacedMap) => places.slice(1).map((each) => (each!.y < height / 2 ? 'top' : 'bottom'));

describe('placesOnMap', () => {
  it('puts what lines come from at the top, what they go to at the bottom, and the middle in the room between', () => {
    const placed = place(star([{ in: 1 }, { out: 1 }]));
    expect(placed).toEqual({ width: 600, height: 400, places: [{ x: 300, y: 200 }, { x: 300, y: 44 }, { x: 300, y: 356 }] });
    // with nothing at the bottom, the middle has that room too
    expect(place(star([{ in: 1 }])).places).toEqual([{ x: 300, y: 252 }, { x: 300, y: 44 }]);
  });

  it('chooses the side with most edge rows, the top when equal, and the bottom where there is no direction', () => {
    expect(sides(place(star([{ in: 1, out: 2 }, { in: 3, out: 2 }, { in: 2, out: 2 }])))).toEqual(['bottom', 'top', 'top']);
    expect(sides(place(star([{ in: 1 }, { out: 1 }], false)))).toEqual(['bottom', 'bottom']);
    // a line one row drew itself is one line
    expect(sides(place({ directed: true, nodes: [{}, { beside: true }], edges: [{ source: 0, target: 1 }, { source: 0, target: 1 }, { source: 1, target: 0 }] }))).toEqual(['bottom']);
  });

  it('stands what is beside over what it is joined to', () => {
    // two nodes side by side. The marks beside come in the other order, and one is joined to both
    const map: MapShape = {
      directed: true, nodes: [{}, {}, { beside: true }, { beside: true }, { beside: true }],
      edges: [{ source: 2, target: 1 }, { source: 3, target: 0 }, { source: 3, target: 1 }, { source: 4, target: 0 }],
    };
    const { places } = place(map, { layout: grid });
    expect(places[0]!.x).toBeLessThan(places[1]!.x);
    expect([4, 3, 2].map((at) => places[at]!.x)).toEqual([176, 300, 424]);
  });

  it('starts another row when one is full, and grows when the room is too small', () => {
    const map = star([{ out: 1 }, { out: 1 }, { out: 1 }]);
    const placed = place(map, { size: { width: 280, height: 100 } });
    expect([placed.width, placed.height]).toEqual([280, 24 + 40 + 64 + 40 + 24 + 40 + 24]);
    expect(placed.places.slice(1)).toEqual([{ x: 78, y: 148 }, { x: 202, y: 148 }, { x: 140, y: 212 }]);
    // a mark wider than the room makes the room wider
    expect(place(map, { size: { width: 10, height: 10 }, sizes: [BOX, BOX, { width: 200, height: 60 }, BOX] }).width).toBe(248);
    expect(place(map, { size: { width: 10, height: 10 }, sizes: [{ width: 300, height: 20 }, BOX, BOX, BOX] }).width).toBe(348);
  });

  it('gives no place to what the layout gives none, and hands on why there is no map', () => {
    const nowhere: NetworkLayout = { name: 'half', place: ({ nodes }) => nodes.map((_, at) => (at === 0 ? null : { x: 0, y: 0 })) };
    const map: MapShape = { directed: true, nodes: [{}, {}, { beside: true }, { beside: true }], edges: [{ source: 2, target: 0 }, { source: 3, target: 1 }] };
    const placed = place(map, { layout: nowhere });
    expect(placed.places).toEqual([null, { x: 300, y: 252 }, { x: 238, y: 44 }, { x: 362, y: 44 }]);
    expect(placesOnMap(map, { size: BOX, sizes: [BOX, BOX, BOX, BOX], layout: 'layered' as never })).toEqual({ rejected: expect.stringContaining('a layout is an object') });
  });

  it('says which size is wrong, with the place it has on the map, and never throws', () => {
    const map = star([{ in: 1 }, { out: 1 }]);
    const why = (more: { readonly size?: unknown; readonly sizes?: unknown }) => {
      const answer = placesOnMap(map, { size: { width: 600, height: 400 }, sizes: [BOX, BOX, BOX], layout: layered, ...more } as MapPlacing);
      return 'rejected' in answer ? answer.rejected : 'placed';
    };
    const side = 'pixels, and each side must be above 0 and at most 1000000';
    expect(why({ sizes: [BOX, BOX] })).toBe('a map of 3 nodes and boxes needs 3 sizes, and 2 came');
    expect(why({ sizes: [BOX, BOX, BOX, BOX] })).toBe('a map of 3 nodes and boxes needs 3 sizes, and 4 came');
    expect(why({ sizes: undefined })).toBe('a map of 3 nodes and boxes needs 3 sizes, and none came');
    expect(why({ sizes: [BOX, BOX, { width: Number.NaN, height: 40 }] })).toBe(`node 2 is NaN by 40 ${side}`);
    expect(why({ sizes: [BOX, { width: 100, height: Infinity }, BOX] })).toBe(`node 1 is 100 by Infinity ${side}`);
    expect(why({ sizes: [BOX, BOX, { width: 1_000_001, height: 40 }] })).toBe(`node 2 is 1000001 by 40 ${side}`);
    expect(why({ sizes: [BOX, undefined, BOX] })).toBe(`node 1 is undefined by undefined ${side}`);
    expect(why({ sizes: Object.assign(Array(3), { 0: BOX, 1: BOX }) })).toBe(`node 2 is undefined by undefined ${side}`);
    for (const [size, by] of [[{ width: Number.NaN, height: 400 }, 'NaN by 400'], [{ width: 600, height: -1 }, '600 by -1'], [{ width: 1_000_001, height: 0 }, '1000001 by 0'], [{ width: '600', height: 400 }, '600 by 400'], [undefined, 'undefined by undefined']] as const) {
      expect(why({ size })).toBe(`the room for a map is ${by} pixels, and each side must be from 0 to 1000000`);
    }
    // a page that is not laid out yet has no room, and the map says how much it needs
    expect(place(map, { size: { width: 0, height: 0 } })).toMatchObject({ width: 148, height: 24 + 40 + 64 + 40 + 64 + 40 + 24 });
  });

  it('refuses a map that grows past the longest side one may have', () => {
    const many = star(Array.from({ length: 3 }, () => ({ out: 1 })));
    const sizes = [BOX, ...Array.from({ length: 3 }, () => ({ width: 100, height: 400_000 }))];
    expect(placesOnMap(many, { size: { width: 100, height: 100 }, sizes, layout: layered })).toEqual({
      rejected: 'this map needs 148 by 1200200 pixels, and the longest side one may have is 1000000; give it more room to the side, or make its nodes and boxes smaller',
    });
  });

  it('places as many beside as there are', () => {
    const count = 150_000;
    const many = star(Array.from({ length: count }, () => ({ out: 1 })));
    const { places } = place(many, { size: { width: 20_000, height: 100 }, sizes: many.nodes.map(() => ({ width: 4, height: 4 })) });
    expect(places).toHaveLength(count + 1);
    expect(places.every((at) => Number.isFinite(at!.x) && Number.isFinite(at!.y))).toBe(true);
  });

  it('places an empty map and a network without boxes', () => {
    expect(place({ directed: true, nodes: [], edges: [] })).toEqual({ width: 600, height: 400, places: [] });
    expect(place({ directed: true, nodes: [{}, {}], edges: [{ source: 0, target: 1 }] }).places).toHaveLength(2);
  });

  it('places the maps of a shop: nothing overlaps, everything is inside, and the same map gets the same places', () => {
    const tree = treeOfShop(THINGS, [['till', 'oven'], ['door', 'shelf'], ['oven', 'shelf'], ['mixer', 'oven'], ['van', 'mixer']]);
    for (const layout of [layered, grid]) {
      for (const path of [[], ['back'], ['back', 'bakery'], ['front'], ['front', 'sales']]) {
        const map = mapOf(tree, ...path);
        const { width, height, places } = place(map, { layout, size: { width: 260, height: 100 } });
        places.forEach((a, i) => {
          expect([a!.x >= 50, a!.y >= 20, a!.x <= width - 50, a!.y <= height - 20]).toEqual([true, true, true, true]);
          for (const b of places.slice(i + 1)) expect(Math.abs(a!.x - b!.x) >= 100 || Math.abs(a!.y - b!.y) >= 40).toBe(true);
        });
        expect(place(answered(mapAt(tree, path)), { layout, size: { width: 260, height: 100 } }).places).toEqual(places);
      }
    }
  });
});
