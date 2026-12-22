/** ONE ROUTE PER EDGE: bundles parted, and led around other nodes when asked. */
import { clearWays, nodesInTheWay, type Look, type Try } from './around.js';
import { bundlesOf, slotsOf, stepOf } from './bundle.js';
import { lineBetween, loopAt, pointsOf, type Route } from './line.js';
import type { PlacedNode } from './shape.js';
import type { NetworkShape, Point } from './types.js';

const STEP = 22; // px between two lines of a bundle
const LOOP = 34, LOOP_STEP = 18; // the `size` of a loop, and how much larger the next one is

/** A route from the edge's source to its target. `behind` counts the nodes it runs behind, 0 when nobody looked. */
export interface EdgeRoute {
  readonly route: Route;
  readonly points: readonly Point[];
  readonly behind: number;
}

/** The route of each edge, by its position in `edges`. Undefined when it is not drawn. */
export function routesOf(network: NetworkShape, placed: readonly (PlacedNode | undefined)[], around: boolean): (EdgeRoute | undefined)[] {
  const routes = network.edges.map((): EdgeRoute | undefined => undefined);
  const look: Look = around ? nodesInTheWay(placed.filter((n) => n !== undefined)) : () => ({ behind: 0, crowded: 0 });

  for (const bundle of bundlesOf(network, (node) => placed[node] !== undefined)) {
    const { a, b, edges } = bundle, from = placed[a]!, to = placed[b]!;
    const attempt = (slot: number, route: Route | undefined, most = Infinity): Try | undefined => {
      const points = route && pointsOf(route);
      return points && { slot, route, points, ...look(points, a, b, most) };
    };
    if (a === b) {
      const step = stepOf(edges.length, LOOP_STEP);
      edges.forEach((edge, slot) => { routes[edge] = attempt(slot, loopAt(from, LOOP + slot * step)); });
      continue;
    }
    const step = stepOf(edges.length, STEP);
    const lineAt = (slot: number, most?: number) => attempt(slot, lineBetween(from, to, slot * step), most);
    // Slots and edges are matched from left to right, so edges led around still lie on their own side of the bundle.
    const slots = slotsOf(bundle, network), order = edges.map((_, i) => i).sort((i, j) => slots[i]! - slots[j]!);
    const ways = around ? clearWays(slots, step, lineAt).sort((p, q) => p.slot - q.slot) : order.map((i) => lineAt(slots[i]!));
    order.forEach((i, place) => {
      const way = ways[place], edge = edges[i]!;
      const back = network.directed && network.edges[edge]!.source === b;
      routes[edge] = way && back ? { ...way, route: [...way.route].reverse(), points: [...way.points].reverse() } : way;
    });
  }
  return routes;
}
