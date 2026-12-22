/** The boxes bench: its shop has the size it was asked for, and its page says when the numbers are void. */
import { describe, expect, it } from 'vitest';
import { networkOf } from '../../src/network/network.js';
import { treeOf } from '../../src/network/tree.js';
import { shopOf } from './shop.js';
// @ts-expect-error the page writer is plain .mjs, so the runner needs no build step
import { tableOf } from './table.mjs';
import results from './results.json' with { type: 'json' };

describe('the shop', () => {
  it('has the nodes, the boxes and the edges asked for, and is the same each time', () => {
    for (const size of [{ nodes: 500, boxes: 40, edges: 1_000 }, { nodes: 5_000, boxes: 400, edges: 10_000 }]) {
      const { nodes, edges, levels } = shopOf(size);
      const network = networkOf(nodes, edges, { key: 'key', source: 'from', target: 'to' }, { directed: true });
      if ('rejected' in network) throw new Error(network.rejected);
      expect(network.nodes).toHaveLength(size.nodes);
      expect(network.edges).toHaveLength(size.edges);
      expect(treeOf(network, nodes, { key: 'key', levels })).toMatchObject({ boxes: { length: size.boxes }, nodesWithHole: 0 });
    }
    expect(shopOf({ nodes: 100, boxes: 25, edges: 50 })).toEqual(shopOf({ nodes: 100, boxes: 25, edges: 50 }));
  });
});

describe('the page', () => {
  it('was measured at the size the map is meant for, with both controls alive', () => {
    expect(results.controls.live).toBe(true);
    expect(results.sizes[0]).toMatchObject({ nodes: 5_000, boxes: 400, edges: 10_000, madeBoxes: 400 });
    expect(tableOf(results)).toContain('5,000 nodes, 400 boxes, 10,000 edges');
  });

  it('voids every number when a control is dead', () => {
    const page = tableOf({ ...results, controls: { ...results.controls, grows: false, live: false } });
    expect(page).toContain('**CONTROL FAILED. Every number below is void.**');
    expect(page).not.toContain('Controls: a block');
  });
});
