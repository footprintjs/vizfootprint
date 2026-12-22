/** GOING AROUND: which nodes a line meets, and the slots of a bundle that meet none. */
import { createPointIndex } from '../../interaction/pointIndex.js';
import { extent } from '../../interaction/search/bounds.js';
import type { Route } from './line.js';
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

/** Looks only at nodes close to the line. */
export function nodesInTheWay(nodes: readonly PlacedNode[]): Look {
  const index = createPointIndex(nodes, { strategy: 'kd-tree' });
  // The index holds the nodes' middles, so a search reaches out by the largest half node.
  const wide = ROOM + nodes.reduce((most, n) => Math.max(most, n.halfWidth), 0);
  const high = ROOM + nodes.reduce((most, n) => Math.max(most, n.halfHeight), 0);
  return (line, a, b, most) => {
    const { x0, y0, x1, y1 } = extent(line);
    // A slanting line fills little of its box. It lies in a strip along the way from its first point to its last.
    const from = line[0]!, u = line.at(-1)!.x - from.x, v = line.at(-1)!.y - from.y;
    const across = (at: Point) => u * (at.y - from.y) - v * (at.x - from.x);
    let left = 0, right = 0;
    for (const at of line) { left = Math.min(left, across(at)); right = Math.max(right, across(at)); }
    const inStrip = (n: PlacedNode) => {
      const middle = across(n), half = Math.abs(u) * (n.halfHeight + ROOM) + Math.abs(v) * (n.halfWidth + ROOM);
      return middle - half < right && middle + half > left;
    };
    const meets = (n: PlacedNode, room: number) => line.some((to, i) => i > 0 && enters(line[i - 1]!, to, n, room));
    let behind = 0, crowded = 0;
    for (const i of index.box({ left: x0 - wide, right: x1 + wide, top: y0 - high, bottom: y1 + high })) {
      const n = nodes[i]!;
      if (n.node === a || n.node === b || !inStrip(n) || !meets(n, ROOM)) continue;
      crowded++;
      if (meets(n, 0) && ++behind > most) break;
    }
    return { behind, crowded };
  };
}

/**
 * One way for each slot asked for. A slot that is clear is kept. The others move to the nearest clear ones,
 * and when there are too few, to those that run behind the fewest nodes. Answers fewer when no more can be seen.
 */
export function clearWays(slots: readonly number[], step: number, attempt: (slot: number, most: number) => Try | undefined): Try[] {
  const ways = slots.map((slot) => attempt(slot, 0)).filter((way) => way?.crowded === 0) as Try[];
  const kept = new Set(ways.map((way) => way.slot));
  const missing = slots.length - ways.length;
  const others: Try[] = []; // the best so far, at most as many as are missing
  const worst = () => others[missing - 1];
  for (let out = Math.abs(slots[0]!) % 1; missing > 0 && worst()?.crowded !== 0 && out * step <= FARTHEST; out++) {
    for (const slot of out ? [out, -out] : [0]) {
      const way = kept.has(slot) ? undefined : attempt(slot, worst()?.behind ?? Infinity);
      if (!way) continue;
      others.push(way);
      others.sort((p, q) => p.behind - q.behind || p.crowded - q.crowded); // the nearest first among equals
      others.splice(missing);
    }
  }
  return [...ways, ...others];
}
