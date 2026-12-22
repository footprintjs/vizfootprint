/** GOING AROUND: which nodes a line meets, and the slots of a bundle that meet none. */
import { PLOT_LIMIT } from '../../interaction/coordinates.js';
import { createPointIndex } from '../../interaction/pointIndex.js';
import { pointsAlong, type Route } from './line.js';
import { enters, type PlacedNode } from './shape.js';
import type { Point } from './types.js';

const ROOM = 4; // px a line keeps from a node it goes around
const FARTHEST = 220; // px a line bows to get around

/** One way a line could run, and how many nodes it runs behind, or runs behind or too close to. */
export interface Try {
  readonly slot: number;
  readonly route: Route;
  readonly points: readonly Point[];
  readonly behind: number;
  readonly crowded: number;
}

/** Counts the nodes a line meets, apart from the two it joins `a` and `b`. Stops once it is behind more than `most`. */
export type Look = (line: readonly Point[], a: number, b: number, most: number) => Pick<Try, 'behind' | 'crowded'>;

/** Every node's middle is on the plot, so a search that reaches past its limit can stop there. */
const onPlot = (at: number): number => Math.max(-PLOT_LIMIT, Math.min(PLOT_LIMIT, at));

/** Searches along the line, piece by piece, so it reads only the nodes close to one of its pieces. */
export function nodesInTheWay(nodes: readonly PlacedNode[]): Look {
  const index = createPointIndex(nodes, { strategy: 'kd-tree' });
  // The index holds the nodes' middles, so a search reaches out by the largest half node.
  const wide = ROOM + nodes.reduce((most, n) => Math.max(most, n.halfWidth), 0);
  const high = ROOM + nodes.reduce((most, n) => Math.max(most, n.halfHeight), 0);
  return (line, a, b, most) => {
    const behind = new Set<number>(), crowded = new Set<number>();
    // A straight line is one long piece, and the box around one that slants is wide: cut it like a curve.
    const pieces = line.length === 2 ? pointsAlong(line) : line;
    for (let i = 1; i < pieces.length && behind.size <= most; i++) {
      const p = pieces[i - 1]!, q = pieces[i]!;
      const near = index.box({
        left: onPlot(Math.min(p.x, q.x) - wide), right: onPlot(Math.max(p.x, q.x) + wide),
        top: onPlot(Math.min(p.y, q.y) - high), bottom: onPlot(Math.max(p.y, q.y) + high),
      });
      for (const k of near) {
        const n = nodes[k]!;
        if (n.node === a || n.node === b || behind.has(k) || !enters(p, q, n, ROOM)) continue;
        crowded.add(k);
        if (enters(p, q, n, 0)) behind.add(k);
      }
    }
    return { behind: behind.size, crowded: crowded.size };
  };
}

/**
 * The way of each slot asked for. A slot that is clear is kept, whatever happens to the others. A blocked one gives way to
 * the nearest clear slot on the open sides, 1 for right and -1 for left. When there is none it takes the way behind the
 * fewest nodes. Undefined when no more can be seen.
 */
export function clearWays(slots: readonly number[], step: number, sides: readonly number[], attempt: (slot: number, most: number) => Try | undefined): (Try | undefined)[] {
  const homes = slots.map((slot) => attempt(slot, 0));
  const kept = new Set(homes.map((way) => (way?.crowded === 0 ? way.slot : undefined)));
  const missing = homes.filter((way) => way?.crowded !== 0).length;
  const others: Try[] = []; // the best so far, at most as many as are missing
  const worst = () => others[missing - 1];
  for (let out = Math.abs(slots[0]!) % 1; missing > 0 && worst()?.crowded !== 0 && out * step <= FARTHEST; out++) {
    for (const slot of new Set(sides.map((side) => side * out))) {
      const way = kept.has(slot) ? undefined : attempt(slot, worst()?.behind ?? Infinity);
      if (!way) continue;
      others.push(way);
      others.sort((p, q) => p.behind - q.behind || p.crowded - q.crowded); // the nearest first among equals
      others.splice(missing);
    }
  }
  return homes.map((way) => (way?.crowded === 0 ? way : others.shift()));
}
