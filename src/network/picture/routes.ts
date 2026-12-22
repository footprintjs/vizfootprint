/** ONE ROUTE PER EDGE: bundles parted, and led around other nodes when asked. */
import { nodesInTheWay, placesOut, waysAround, type Look, type Way } from './around.js';
import { bundlesOf, lanesOf, startOf, stepOf } from './bundle.js';
import { lineBetween, loopAt, type Line } from './line.js';
import type { PlacedNode } from './shape.js';
import type { NetworkShape } from './types.js';

const STEP = 22; // px between two lines of a bundle
const LOOP = 34, LOOP_STEP = 18; // the `size` of a loop, and how much larger the next one is

/** A line from the end the edge runs from to the other (`startOf`). `behind` counts the nodes it runs behind, 0 when nobody looked. */
export interface EdgeRoute extends Line {
  readonly behind: number;
}

/** The route of each edge, by its position in `edges`. Undefined when it is not drawn. */
export function routesOf(network: NetworkShape, placed: readonly (PlacedNode | undefined)[], around: boolean): (EdgeRoute | undefined)[] {
  const routes = network.edges.map((): EdgeRoute | undefined => undefined);
  const look: Look = around ? nodesInTheWay(placed.filter((n) => n !== undefined)) : () => ({ behind: 0, crowded: 0 });

  for (const bundle of bundlesOf(network, (node) => placed[node] !== undefined)) {
    const { a, b, edges } = bundle, from = placed[a]!, to = placed[b]!;
    const met = (line: Line, most = Infinity) => look(line.points, a, b, most);
    if (a === b) {
      const step = stepOf(edges.length, LOOP_STEP);
      edges.forEach((edge, i) => {
        const loop = loopAt(from, LOOP + i * step);
        routes[edge] = { ...loop, ...met(loop) };
      });
      continue;
    }
    if (!lineBetween(from, to, 0)) continue;
    const lanes = lanesOf(bundle, network), usual = stepOf(edges.length, STEP);
    // A bow may run into its own two nodes when they are large or near. Then the whole bundle stands closer, so all of it is drawn.
    // That ends, because the straight line above was drawn, and so is any bow close enough to it.
    let closer = 1;
    const lineAt = (slot: number) => lineBetween(from, to, (slot * usual) / closer);
    while (lanes.some(({ slots }) => slots.some((slot) => !lineAt(slot)))) closer *= 2;
    const wayAt = (slot: number, most?: number): Way | undefined => {
      const line = lineAt(slot);
      return line && { slot, ...line, ...met(line, most) };
    };
    const last = Math.max(...lanes.map(({ slots }) => Math.abs(slots.at(-1)!)));
    const ways = around ? waysAround(lanes, placesOut(last, usual / closer, closer), wayAt) : lanes.map(({ slots }) => slots.map((slot) => wayAt(slot)!));
    lanes.forEach((lane, l) => lane.edges.forEach((edge, i) => {
      const way = ways[l]![i], ends = network.edges[edge]!;
      const back = ends[startOf(network.directed, ends)] === b;
      routes[edge] = way && back ? { ...way, route: [...way.route].reverse(), points: [...way.points].reverse() } : way;
    }));
  }
  return routes;
}
