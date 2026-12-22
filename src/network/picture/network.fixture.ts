/** Small networks for the tests, by hand and at random from a seed. */
import { mulberry32 } from '../../fdr/rng.js';
import type { NetworkShape, PlacedShape } from './types.js';

/** Nodes `0 .. count - 1` and one edge per pair of ends. */
export const networkOfPairs = (count: number, pairs: readonly (readonly [number, number])[], directed = true): NetworkShape => ({
  directed,
  nodes: Array.from({ length: count }, (_, row) => ({ key: `n${row}`, row })),
  edges: pairs.map(([source, target], row) => ({ row, source, target })),
});

export interface Sample {
  readonly name: string;
  readonly network: NetworkShape;
  readonly places: readonly (PlacedShape | undefined)[];
}

/** Circles, boxes and nodes with no place, some of them touching; edges with twins, two-way pairs and loops. */
export function randomSample(seed: number, directed = seed % 2 === 0): Sample {
  const random = mulberry32(seed);
  const below = (n: number) => Math.floor(random() * n);
  const count = 1 + below(24), wide = 200 + random() * 900;
  const places = Array.from({ length: count }, (): PlacedShape | undefined => {
    if (random() < 0.1) return undefined;
    const at = { x: random() * wide - 100, y: random() * wide };
    return random() < 0.5 ? { ...at, r: 3 + random() * 25 } : { ...at, width: 20 + random() * 120, height: 12 + random() * 50 };
  });
  const pairs: [number, number][] = [];
  for (let i = below(count * 3); i > 0; i--) {
    const pair: [number, number] = [below(count), below(count)];
    pairs.push(pair);
    if (random() < 0.3) for (let twins = below(6); twins > 0; twins--) pairs.push(random() < 0.5 ? pair : [pair[1], pair[0]]);
  }
  return { name: `seed ${seed}`, network: networkOfPairs(count, pairs, directed), places };
}

export const samples = (count: number): Sample[] => Array.from({ length: count }, (_, seed) => randomSample(seed));
