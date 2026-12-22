import type { NodeSize } from '../slot.js';

/** The free space between two layers, where the lines run. */
export const LAYER_GAP = 80;

/** Nodes placed by themselves: the middle of each, inside a box whose top left corner is 0, 0. */
export interface Block extends NodeSize {
  readonly places: readonly (readonly [number, number])[];
}

/** One piece as a block: the layers under each other, each as tall as its tallest node, and the left edge at 0. */
export function blockOf(sizes: readonly NodeSize[], rank: readonly number[], x: readonly number[]): Block {
  const tall: number[] = [];
  rank.forEach((layer, v) => void (tall[layer] = Math.max(tall[layer] ?? 0, sizes[v]!.height)));
  let height = -LAYER_GAP;
  const middle = Array.from(tall, (side) => {
    const top = height + LAYER_GAP;
    height = top + side;
    return top + side / 2;
  });
  const left = sizes.reduce((least, size, v) => Math.min(least, x[v]! - size.width / 2), Infinity);
  const right = sizes.reduce((most, size, v) => Math.max(most, x[v]! + size.width / 2), -Infinity);
  return { width: right - left, height, places: sizes.map((_, v) => [x[v]! - left, middle[rank[v]!]!]) };
}
