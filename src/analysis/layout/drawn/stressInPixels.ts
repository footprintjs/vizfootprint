import { NODE_GAP } from '../sizes.js';
import type { NetworkLayout, NodePlace, NodeSize } from '../slot.js';
import { stress } from '../stress.js';
import { MAP_SIDE_LIMIT } from './map.js';

/** How far one step may be stretched to part nodes that `stress` put close together, in lengths of the usual step. */
const MOST_STRETCH = 10;

const extent = (at: readonly number[]): number => at.reduce((a, b) => Math.max(a, b)) - at.reduce((a, b) => Math.min(a, b));

/** The pixels between two nodes one step apart: the longest side of a node and a gap, or more where two nodes would meet, as far as the map has room. */
function stepOf(nodes: readonly NodeSize[], places: readonly { readonly x: number; readonly y: number }[]): number {
  const side = nodes.reduce((most, { width, height }) => Math.max(most, width, height), 0);
  const usual = side + NODE_GAP;
  let step = usual;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      const across = (NODE_GAP + (nodes[i]!.width + nodes[j]!.width) / 2) / Math.abs(places[i]!.x - places[j]!.x);
      const down = (NODE_GAP + (nodes[i]!.height + nodes[j]!.height) / 2) / Math.abs(places[i]!.y - places[j]!.y);
      step = Math.max(step, Math.min(across, down)); // parted one way is parted
    }
  }
  const span = Math.max(extent(places.map(({ x }) => x)), extent(places.map(({ y }) => y)));
  const room = (MAP_SIDE_LIMIT - side - 1) / span; // 1: the places are rounded
  return Math.max(usual, Math.min(step, usual * MOST_STRETCH, room));
}

/**
 * Experimental. `stress` for a drawing. Its places count steps between nodes, so here a step gets a length: one for the whole map,
 * across and down alike, so the distances still say what they say. Whole pixels, so a last digit that differs from
 * one machine to the next does not reach the picture.
 */
export const stressInPixels: NetworkLayout = {
  name: stress.name,
  place(input) {
    if (input.nodes.length === 0) return [];
    const places = stress.place(input) as readonly Exclude<NodePlace, null>[]; // it has a place for every node
    const step = stepOf(input.nodes, places);
    return places.map(({ x, y }) => ({ x: Math.round(x * step), y: Math.round(y * step) }));
  },
};
