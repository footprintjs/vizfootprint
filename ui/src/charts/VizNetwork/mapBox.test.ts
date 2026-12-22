import { describe, expect, it } from 'vitest';
import { networkPicture, type Network, type PlacedShape } from 'vizfootprint/interaction';
import { halfOf, mapBoxOf } from './mapBox.js';

const network = (count: number, edges: Network['edges'] = []): Network => ({ directed: false, nodes: Array.from({ length: count }, (_, row) => ({ key: row, row })), edges, omitted: { nodesWithoutKey: 0, edgesWithoutEnd: 0, edgesWithoutNode: 0 } });
const box = (places: readonly PlacedShape[], edges?: Network['edges']) => mapBoxOf(networkPicture(network(places.length, edges), places));

describe('the box of a map', () => {
  it('leaves the margin of the chart, 16 px, around every node', () => {
    expect(box([{ x: 50, y: 20, width: 100, height: 40 }, { x: 10, y: 90, r: 10 }])).toEqual({ x: -16, y: -16, width: 132, height: 132 });
    expect(box([{ x: 5.5, y: 5.2, r: 5.2 }])).toEqual({ x: -16, y: -16, width: 43, height: 43 });
    expect(box([])).toEqual({ x: -11, y: -11, width: 22, height: 22 });
  });

  it('grows for a line that leaves the nodes, a loop at the top right corner for one', () => {
    const at = [{ x: 50, y: 20, width: 100, height: 40 }];
    const [alone, looped] = [box(at), box(at, [{ row: 0, source: 0, target: 0 }])];
    expect(looped.y).toBeLessThan(alone.y);
    expect(looped.x + looped.width).toBeGreaterThan(alone.x + alone.width);
    expect(looped.height - alone.height).toBe(alone.y - looped.y);
  });

  it('cuts nothing off, on random maps with loops, bows and places before 0', () => {
    let seed = 7;
    const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const upTo = (most: number) => Math.floor(next() * most);
    for (let round = 0; round < 300; round += 1) {
      const count = 1 + upTo(12);
      const places = Array.from({ length: count }, (): PlacedShape => {
        const at = { x: next() * 2000 - 500, y: next() * 2000 - 500 };
        return next() < 0.5 ? { ...at, r: 1 + next() * 40 } : { ...at, width: 1 + next() * 300, height: 1 + next() * 90 };
      });
      const picture = networkPicture(network(count, Array.from({ length: upTo(20) }, (_, row) => ({ row, source: upTo(count), target: upTo(count) }))), places);
      const { x, y, width, height } = mapBoxOf(picture);
      const reach = [
        ...picture.nodes.map((node) => { const [dx, dy] = halfOf(node); return [node.x - dx, node.x + dx, node.y - dy, node.y + dy]; }),
        ...picture.edges.flatMap(({ points }) => points.map((point) => [point.x, point.x, point.y, point.y])),
      ];
      for (const [left, right, top, bottom] of reach) expect(left! >= x + 2 && right! <= x + width - 2 && top! >= y + 2 && bottom! <= y + height - 2, `round ${round}`).toBe(true);
    }
  });

  it('knows half of a circle and half of a box', () => {
    expect([halfOf({ r: 7 }), halfOf({ width: 30, height: 8 })]).toEqual([[7, 7], [15, 4]]);
  });
});
