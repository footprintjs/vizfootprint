import { crossingsOf } from './crossings.js';
import { averageOf, type Lanes } from './lanes.js';

/** How often the order is swept, down and up in turn. */
const SWEEPS = 24;

/**
 * THE ORDER INSIDE EACH LAYER, so that few ties cross: each spot moves to the
 * average place of the spots it is tied to in the layer just swept, downward
 * and upward in turn. The order with the fewest crossings is kept.
 */
export function orderOf({ layers, up, down, width }: Lanes): readonly (readonly number[])[] {
  const current = layers.map((layer) => [...layer]);
  const position = width.map(() => 0);
  const pull = width.map(() => 0);
  const settle = (layer: readonly number[]): void => layer.forEach((spot, i) => void (position[spot] = i));
  layers.forEach(settle);

  let best = layers;
  let fewest = crossingsOf(current, down, position);
  for (let sweep = 0; sweep < SWEEPS && fewest > 0; sweep += 1) {
    const upward = sweep % 2 === 1;
    const near = upward ? down : up;
    for (const layer of upward ? [...current].reverse() : current) {
      for (const spot of layer) pull[spot] = averageOf(near[spot]!, position) ?? position[spot]!;
      layer.sort((a, b) => pull[a]! - pull[b]! || position[a]! - position[b]!);
      settle(layer);
    }
    const crossings = crossingsOf(current, down, position);
    if (crossings >= fewest) continue;
    fewest = crossings;
    best = current.map((layer) => [...layer]);
  }
  return best;
}
