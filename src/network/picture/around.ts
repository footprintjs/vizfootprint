/** GOING AROUND: which nodes a line meets, and the slots of a bundle that meet none. */
import { PLOT_LIMIT } from '../../interaction/coordinates.js';
import { createPointIndex } from '../../interaction/pointIndex.js';
import type { Lane } from './bundle.js';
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

type Attempt = (slot: number, most: number) => Try | undefined;

/** The slots from the lane's first one outward, on these sides, that nobody has. */
function* outward(first: number, step: number, sides: readonly number[], taken: ReadonlySet<number | undefined>): Generator<number> {
  for (let out = Math.abs(first) % 1; out * step <= FARTHEST; out++) {
    for (const slot of new Set(sides.map((side) => side * out))) if (!taken.has(slot)) yield slot;
  }
}

/** The best ways of some slots, `count` at most: behind the fewest nodes and never more than `most`, then the least crowded, then the first. */
function bestWays(count: number, slots: Iterable<number>, most: number, attempt: Attempt): Try[] {
  const best: Try[] = [];
  const worst = () => best[count - 1];
  if (count > 0) for (const slot of slots) {
    const way = attempt(slot, worst()?.behind ?? most);
    if (way && way.behind <= most) {
      best.push(way);
      best.sort((p, q) => p.behind - q.behind || p.crowded - q.crowded);
      best.splice(count);
    }
    if (worst()?.crowded === 0) break;
  }
  return best;
}

/**
 * The way of each slot asked for. A slot that is clear is kept, whatever happens to the others. A blocked one gives way to
 * the nearest clear slot on the open sides, 1 for right and -1 for left. When there is none it takes the way behind the
 * fewest nodes. Undefined when no more can be seen.
 */
export function clearWays(slots: readonly number[], step: number, sides: readonly number[], attempt: Attempt): (Try | undefined)[] {
  const homes = slots.map((slot) => attempt(slot, 0)).map((way) => (way?.crowded === 0 ? way : undefined));
  const others = bestWays(homes.filter((way) => !way).length, outward(slots[0]!, step, sides, new Set(homes.map((way) => way?.slot))), Infinity, attempt);
  return homes.map((way) => way ?? others.shift());
}

/**
 * The ways of all lanes of a bundle, each on its own open sides first. A line that would stay behind a node there crosses
 * to the closed side, where a way is behind no node and no other line of the bundle has it.
 */
export function waysAround(lanes: readonly Lane[], step: number, attempt: Attempt): (Try | undefined)[][] {
  const ways = lanes.map(({ slots, sides }) => clearWays(slots, step, sides, attempt));
  const taken = new Set(ways.flat().map((way) => way?.slot));
  return ways.map((own, lane) => {
    const { slots, sides } = lanes[lane]!, closed = ([1, -1] as const).filter((side) => !sides.includes(side));
    const over = bestWays(own.filter((way) => way?.behind !== 0).length, outward(slots[0]!, step, closed, taken), 0, attempt);
    return own.map((way) => (way?.behind === 0 ? way : over.shift() ?? way));
  });
}
