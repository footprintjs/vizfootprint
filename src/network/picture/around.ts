/** GOING AROUND: which nodes a line meets, and the slots of a bundle that meet none. */
import { PLOT_LIMIT } from '../../interaction/coordinates.js';
import { createPointIndex } from '../../interaction/pointIndex.js';
import type { Lane } from './bundle.js';
import { pointsAlong, type Line } from './line.js';
import { enters, type PlacedNode } from './shape.js';
import type { Point } from './types.js';

const ROOM = 4; // px a line keeps from a node it goes around
const FARTHEST = 220; // px a line bows to get around

/** One way a line could run, and how many nodes it runs behind, or runs behind or too close to. */
export interface Way extends Line {
  readonly slot: number;
  readonly behind: number;
  readonly crowded: number;
}

/** Counts the nodes a line meets, apart from the two it joins `a` and `b`. Stops once it is behind more than `most`. */
export type Look = (line: readonly Point[], a: number, b: number, most: number) => Pick<Way, 'behind' | 'crowded'>;

/** Nodes found by their middles, so a search reaches out by the largest half node there is. */
function searchOf(nodes: readonly PlacedNode[]) {
  return {
    nodes,
    index: createPointIndex(nodes, { strategy: 'kd-tree' }),
    wide: ROOM + nodes.reduce((most, n) => Math.max(most, n.halfWidth), 0),
    high: ROOM + nodes.reduce((most, n) => Math.max(most, n.halfHeight), 0),
  };
}

/** Nodes of about one size together, each group up to four times as large as the one before: a few large nodes then widen no search but their own. */
function bySize(nodes: readonly PlacedNode[]): PlacedNode[][] {
  const groups = new Map<number, PlacedNode[]>();
  for (const n of nodes) {
    const size = Math.ceil(Math.log2(Math.max(1, n.halfWidth, n.halfHeight)) / 2), group = groups.get(size);
    if (group) group.push(n);
    else groups.set(size, [n]);
  }
  return [...groups.values()];
}

/** Every node's middle is on the plot, so a search that reaches past its limit can stop there. */
const onPlot = (at: number): number => Math.max(-PLOT_LIMIT, Math.min(PLOT_LIMIT, at));

/** Searches along the line, piece by piece, so it reads only the nodes close to one of its pieces. */
export function nodesInTheWay(nodes: readonly PlacedNode[]): Look {
  const searches = bySize(nodes).map(searchOf);
  return (line, a, b, most) => {
    const behind = new Set<PlacedNode>(), crowded = new Set<PlacedNode>();
    // A straight line is one long piece, and the box around one that slants is wide: cut it like a curve.
    const pieces = line.length === 2 ? pointsAlong(line) : line;
    for (let i = 1; i < pieces.length && behind.size <= most; i++) {
      const p = pieces[i - 1]!, q = pieces[i]!;
      for (const { nodes: some, index, wide, high } of searches) {
        const near = index.box({
          left: onPlot(Math.min(p.x, q.x) - wide), right: onPlot(Math.max(p.x, q.x) + wide),
          top: onPlot(Math.min(p.y, q.y) - high), bottom: onPlot(Math.max(p.y, q.y) + high),
        });
        for (const k of near) {
          const n = some[k]!;
          if (n.node === a || n.node === b || !enters(p, q, n, ROOM)) continue;
          crowded.add(n);
          if (enters(p, q, n, 0)) behind.add(n);
        }
      }
    }
    return { behind: behind.size, crowded: crowded.size };
  };
}

/** The way at a slot, looked at until it is behind more than `most` nodes. Undefined when a line there would run into its own two nodes. */
type WayAt = (slot: number, most: number) => Way | undefined;

/**
 * How far from the middle the lines of a bundle look for a way, in slots, the nearest first: at its own places, out to the
 * `last` one, and from there to 220 px at the places it would have if it did not stand `closer`. So a bundle that stands
 * very close looks at no more ways than another.
 */
export function placesOut(last: number, step: number, closer: number): number[] {
  const middle = last % 1, places: number[] = []; // 0 when a slot is straight, else one half
  for (let out = middle; out <= last; out++) places.push(out);
  for (let out = middle * closer; out * step <= FARTHEST; out += closer) if (out > last) places.push(out);
  return places;
}

/** The slots at these places, on these sides, that nobody has. */
function* free(places: readonly number[], sides: readonly number[], taken: ReadonlySet<number | undefined>): Generator<number> {
  for (const out of places) for (const slot of new Set(sides.map((side) => side * out))) if (!taken.has(slot)) yield slot;
}

/** The best ways of some slots, `count` at most: behind the fewest nodes and never more than `most`, then the least crowded, then the first. */
function bestWays(count: number, slots: Iterable<number>, most: number, wayAt: WayAt): Way[] {
  const best: Way[] = [];
  const worst = () => best[count - 1];
  if (count > 0) for (const slot of slots) {
    const way = wayAt(slot, worst()?.behind ?? most);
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
 * fewest nodes. A bundle's own slots can always be drawn, so there is a way for each.
 */
export function clearWays(slots: readonly number[], places: readonly number[], sides: readonly number[], wayAt: WayAt): Way[] {
  const homes = slots.map((slot) => wayAt(slot, 0)).map((way) => (way?.crowded === 0 ? way : undefined));
  const others = bestWays(homes.filter((way) => !way).length, free(places, sides, new Set(homes.map((way) => way?.slot))), Infinity, wayAt);
  return homes.map((way) => way ?? others.shift()!);
}

/**
 * The ways of all lanes of a bundle, each on its own open sides first. A line that would stay behind a node there crosses
 * to the closed side, where a way is behind no node and no other line of the bundle has it. The one behind the most
 * nodes goes first.
 */
export function waysAround(lanes: readonly Lane[], places: readonly number[], wayAt: WayAt): Way[][] {
  const ways = lanes.map(({ slots, sides }) => clearWays(slots, places, sides, wayAt));
  const taken = new Set(ways.flat().map(({ slot }) => slot));
  return ways.map((own, lane) => {
    const closed = ([1, -1] as const).filter((side) => !lanes[lane]!.sides.includes(side));
    const blocked = own.filter(({ behind }) => behind > 0);
    const over = bestWays(blocked.length, free(places, closed, taken), 0, wayAt);
    const crossing = blocked.slice(blocked.length - over.length); // `clearWays` gave them out best first
    return own.map((way) => (crossing.includes(way) ? over.shift()! : way));
  });
}
