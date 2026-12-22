/** ONE ROUTE PER EDGE: bundles parted, and led around other nodes when asked. */
import { nodesInTheWay, waysAround, type Look, type Try } from './around.js';
import { bundlesOf, lanesOf, startOf, stepOf } from './bundle.js';
import { lineBetween, loopAt, pointsOf, type Route } from './line.js';
import type { PlacedNode } from './shape.js';
import type { NetworkShape, Point } from './types.js';

const STEP = 22; // px between two lines of a bundle
const LOOP = 34, LOOP_STEP = 18; // the `size` of a loop, and how much larger the next one is

/** A route from the end the edge runs from to the other (`startOf`). `behind` counts the nodes it runs behind, 0 when nobody looked. */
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
    const lanes = lanesOf(bundle, network);
    const ways = around ? waysAround(lanes, step, lineAt) : lanes.map(({ slots }) => slots.map((slot) => lineAt(slot)));
    lanes.forEach((lane, l) => lane.edges.forEach((edge, i) => {
      const way = ways[l]![i], ends = network.edges[edge]!;
      const back = ends[startOf(network.directed, ends)] === b;
      routes[edge] = way && back ? { ...way, route: [...way.route].reverse(), points: [...way.points].reverse() } : way;
    }));
  }
  return routes;
}
