import { isNodeSide } from '../sizes.js';
import { placesOf, type LayoutInput, type NetworkLayout, type NodePlace, type NodeSize } from '../slot.js';

/** Experimental. A map ready to draw one to one: it begins at 0, 0 and holds every node whole. Pixels, with y growing downward. */
export interface PlacedMap {
  readonly width: number;
  readonly height: number;
  /** The middle of each node, in the order they came in. `null`: the layout has no place for it. */
  readonly places: readonly NodePlace[];
}

/** The longest side of a map, in pixels. Far above it a browser no longer draws to the pixel, or not at all. */
export const MAP_SIDE_LIMIT = 1_000_000;

/** Is this a layout? JavaScript hands in anything, also something that cannot be read. */
function isLayout(layout: unknown): layout is NetworkLayout {
  try {
    const { name, place } = Object(layout) as Partial<NetworkLayout>;
    return typeof name === 'string' && typeof place === 'function';
  } catch {
    return false;
  }
}

/** The first size that no node can be drawn with, in one sentence. A hole in the list is one too. */
export function oddSize(sizes: readonly NodeSize[]): { readonly rejected: string } | undefined {
  const sides = (at: number): unknown[] => [sizes[at]?.width, sizes[at]?.height];
  const odd = sizes.findIndex((_, at) => sides(at).some((side) => !isNodeSide(side) || side > MAP_SIDE_LIMIT));
  return odd < 0 ? undefined : { rejected: `node ${odd} is ${sides(odd).map(String).join(' by ')} pixels, and each side must be above 0 and at most ${MAP_SIDE_LIMIT}` };
}

/**
 * Experimental. RUN A LAYOUT FOR A DRAWING: from the sizes and the edges to places in pixels, or to one sentence that
 * says why not, for the chart to show. It throws for nothing a layout does. Fewer than two nodes need no layout, so
 * none is asked, and one node that has a size is always drawn.
 */
export function networkMap(layout: NetworkLayout, { nodes, edges, directed }: Omit<LayoutInput, 'options'>): PlacedMap | { readonly rejected: string } {
  if (!isLayout(layout)) return { rejected: 'a layout is an object with a "name" and a function "place", such as layered, grid or stress from "vizfootprint/analysis"' };
  const odd = oddSize(nodes);
  if (odd) return odd;
  let places: readonly NodePlace[] = nodes.map(() => ({ x: 0, y: 0 }));
  if (nodes.length > 1) {
    try {
      // copies: a host's layout may sort or change what it is handed
      places = placesOf(layout, { nodes: nodes.map(({ width, height }) => ({ width, height })), edges: edges.map(({ source, target }) => ({ source, target })), directed, options: {} });
    } catch (error) {
      return { rejected: (error as Error).message };
    }
  }
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  places.forEach((place, i) => {
    if (place === null) return;
    const { width, height } = nodes[i]!;
    left = Math.min(left, place.x - width / 2);
    right = Math.max(right, place.x + width / 2);
    top = Math.min(top, place.y - height / 2);
    bottom = Math.max(bottom, place.y + height / 2);
  });
  const [width, height] = left === Infinity ? [0, 0] : [right - left, bottom - top];
  if (Math.max(width, height) > MAP_SIDE_LIMIT) {
    return { rejected: `the layout "${layout.name}" makes a map of ${Math.round(width)} by ${Math.round(height)} pixels, and the longest side one may have is ${MAP_SIDE_LIMIT}; show fewer nodes, or use another layout` };
  }
  return { width, height, places: places.map((place) => place && { x: place.x - left, y: place.y - top }) };
}
