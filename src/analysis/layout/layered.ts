import { LayoutError } from './contract.js';
import { blockOf } from './layered/block.js';
import { downwardOf } from './layered/downward.js';
import { lanesOf } from './layered/lanes.js';
import { orderOf } from './layered/order.js';
import { piecesOf } from './layered/pieces.js';
import { ranksOf } from './layered/ranks.js';
import { rowsOf } from './layered/rows.js';
import { spreadOf } from './layered/spread.js';
import type { NetworkLayout, NodePlace, NodeSize } from './slot.js';

/**
 * How many steps `layered` takes at most: one for each node, and one for each
 * layer an edge goes down. An edge over ten layers is ten steps, because it
 * needs room in every layer it passes. `bench/layout/layered-table.md` has the
 * times this number was chosen from.
 */
export const LAYERED_STEP_CAP = 50_000;

/** Which nodes stand below each node, and the layer of each. */
interface Layering {
  readonly below: readonly (readonly number[])[];
  readonly rank: readonly number[];
}

/** The steps a map takes, counted before any of them is taken. */
export function stepsOf({ below, rank }: Layering): number {
  return below.reduce((sum, targets, v) => sum + targets.reduce((down, w) => down + rank[w]! - rank[v]!, 1), 0);
}

/** Place the layers: each piece by itself, then the pieces in rows. */
export function placeLayers(nodes: readonly NodeSize[], { below, rank }: Layering): readonly NodePlace[] {
  const pieces = piecesOf(below);
  const inPiece = nodes.map(() => 0);
  const blocks = pieces.map((piece) => {
    piece.forEach((v, i) => void (inPiece[v] = i));
    const sizes = piece.map((v) => nodes[v]!);
    const ranks = piece.map((v) => rank[v]!);
    const lanes = lanesOf(sizes, piece.map((v) => below[v]!.map((w) => inPiece[w]!)), ranks);
    return blockOf(sizes, ranks, spreadOf(lanes, orderOf(lanes)));
  });
  const places: NodePlace[] = nodes.map(() => null);
  rowsOf(blocks).forEach(([left, top], i) => {
    pieces[i]!.forEach((v, j) => {
      const [x, y] = blocks[i]!.places[j]!;
      places[v] = { x: left + x, y: top + y };
    });
  });
  return places;
}

/** Experimental. A map read from top to bottom. Every edge goes down, except one that closes a circle. The steps are one module each, in `./layered/README.md`. */
export const layered: NetworkLayout = {
  name: 'layered',
  place({ nodes, edges }) {
    const below = downwardOf(nodes.length, edges.map(({ source, target }) => [source, target]));
    const layering = { below, rank: ranksOf(below) };
    const steps = stepsOf(layering);
    if (steps > LAYERED_STEP_CAP) {
      throw new LayoutError(
        `the layout "layered" takes one step for each node and one for each layer an edge goes down: ` +
          `this network takes ${steps} steps and the ceiling is ${LAYERED_STEP_CAP}; filter the edges down, or use the layout "grid"`,
      );
    }
    return placeLayers(nodes, layering);
  },
};
