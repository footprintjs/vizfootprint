import { NODE_GAP } from '../sizes.js';
import { averageOf, type Lanes } from './lanes.js';

/** How often every layer is pulled, down and up in turn. */
const PULLS = 24;

/**
 * THE x OF EACH SPOT. Every layer starts packed around the middle. Then each
 * spot is pulled towards the average x of the spots it is tied to, in the
 * order it has, and never closer to the one beside it than a gap: the layer is
 * pushed apart once from the left and once from the right, and the middle of
 * the two is taken, so both answers keep the gaps and so does theirs.
 */
export function spreadOf({ width, up, down }: Lanes, order: readonly (readonly number[])[]): readonly number[] {
  const apart = (a: number, b: number): number => (width[a]! + width[b]!) / 2 + NODE_GAP;
  const x = width.map(() => 0);
  for (const layer of order) {
    for (let i = 1; i < layer.length; i += 1) x[layer[i]!] = x[layer[i - 1]!]! + apart(layer[i - 1]!, layer[i]!);
    const middle = x[layer[layer.length - 1]!]! / 2;
    for (const spot of layer) x[spot]! -= middle;
  }
  const tied = width.map((_, spot) => [...up[spot]!, ...down[spot]!]);
  for (let pull = 0; pull < PULLS; pull += 1) {
    for (const layer of pull % 2 === 1 ? [...order].reverse() : order) {
      const fromLeft = layer.map((spot) => averageOf(tied[spot]!, x) ?? x[spot]!);
      const fromRight = [...fromLeft];
      for (let i = 1; i < layer.length; i += 1) fromLeft[i] = Math.max(fromLeft[i]!, fromLeft[i - 1]! + apart(layer[i - 1]!, layer[i]!));
      for (let i = layer.length - 2; i >= 0; i -= 1) fromRight[i] = Math.min(fromRight[i]!, fromRight[i + 1]! - apart(layer[i]!, layer[i + 1]!));
      layer.forEach((spot, i) => void (x[spot] = (fromLeft[i]! + fromRight[i]!) / 2));
    }
  }
  return x;
}
