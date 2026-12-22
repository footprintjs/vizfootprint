import { LAYOUT_DEFAULT_ITERATIONS, LAYOUT_DEFAULT_SEED } from './contract.js';
import { distancesOf, neighboursOf } from './graph.js';
import { place } from './place.js';
import { turnOver, type NetworkLayout, type NodePlace } from './slot.js';

export interface StressOptions {
  readonly seed?: number;
  readonly iterations?: number;
  /** Where each node already is, as a slot counts it. It stays there. `null`: a new node. */
  readonly start?: readonly NodePlace[];
}

/**
 * `stress` as a layout. It places by distance alone: no size, no direction,
 * and one hop is one unit. `place` counts y upward, so its answer is turned
 * over here, and `turnOver` gives the exact number back on the way into a column.
 */
export const stress: NetworkLayout<StressOptions> = {
  name: 'stress',
  place({ nodes, edges, options: { seed = LAYOUT_DEFAULT_SEED, iterations = LAYOUT_DEFAULT_ITERATIONS, start = [] } = {} }) {
    const placed = place({
      distances: distancesOf({ n: nodes.length, neighbours: neighboursOf(nodes.length, edges.map(({ source, target }) => [source, target])) }),
      seed,
      iterations,
      x0: nodes.map((_, i) => start[i]?.x ?? Number.NaN),
      y0: nodes.map((_, i) => turnOver(start[i]?.y ?? Number.NaN)),
      anchored: nodes.map((_, i) => (start[i] ? 1 : 0)),
    });
    return nodes.map((_, i) => ({ x: placed.x[i]!, y: turnOver(placed.y[i]!) }));
  },
};
