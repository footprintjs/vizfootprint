import type { NodeSize } from '../slot.js';

/** The width a passing edge keeps free in a layer. */
const LANE_WIDTH = 40;

/**
 * One piece as layers of spots. A spot below `nodes` is that node of the
 * piece. The others are STAND-INS: an edge that passes a layer gets one spot
 * there, so its line has room of its own. Every tie then joins two layers
 * that are neighbours.
 */
export interface Lanes {
  readonly nodes: number;
  /** The width of each spot. */
  readonly width: readonly number[];
  /** The spots each spot is tied to in the layer above and in the one below. */
  readonly up: readonly (readonly number[])[];
  readonly down: readonly (readonly number[])[];
  /** The spots of each layer, top first. */
  readonly layers: readonly (readonly number[])[];
}

export function lanesOf(sizes: readonly NodeSize[], below: readonly (readonly number[])[], rank: readonly number[]): Lanes {
  const width = sizes.map((size) => size.width);
  const up: number[][] = sizes.map(() => []);
  const down: number[][] = sizes.map(() => []);
  const layers: number[][] = [];
  const stand = (spot: number, layer: number) => void (layers[layer] ??= []).push(spot);
  const tie = (a: number, b: number): void => {
    down[a]!.push(b);
    up[b]!.push(a);
  };
  rank.forEach((layer, v) => stand(v, layer));
  below.forEach((nodes, v) => {
    for (const w of nodes) {
      let last = v;
      for (let layer = rank[v]! + 1; layer < rank[w]!; layer += 1) {
        const spot = width.push(LANE_WIDTH) - 1;
        up.push([]);
        down.push([]);
        stand(spot, layer);
        tie(last, spot);
        last = spot;
      }
      tie(last, w);
    }
  });
  return { nodes: sizes.length, width, up, down, layers };
}

/** The average of what `at` holds for these spots, or nothing when there is none. */
export function averageOf(spots: readonly number[], at: readonly number[]): number | undefined {
  return spots.length === 0 ? undefined : spots.reduce((sum, spot) => sum + at[spot]!, 0) / spots.length;
}
