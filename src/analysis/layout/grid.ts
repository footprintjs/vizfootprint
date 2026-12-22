import type { Row } from '../../data/types.js';
import { cellString } from '../../data/cellText.js';
import { cellReader } from '../../data/rowRecord.js';
import { LayoutError } from './contract.js';
import { NODE_GAP } from './sizes.js';
import type { NetworkLayout, NodeSize } from './slot.js';

/** The row and the column one node stands in, as whole numbers. `null`: it has none. */
export type GridCell = readonly [number, number] | null;

export interface GridOptions {
  /** One per node. Left out, the nodes fill a block in the order they come in. */
  readonly cells?: readonly GridCell[];
}

/** Experimental. Rows and columns. Row 0 is the top one, column 0 the left one, and a number nobody uses leaves a gap. */
export const grid: NetworkLayout<GridOptions> = {
  name: 'grid',
  place({ nodes, options: { cells = blockOf(nodes.length) } = {} }) {
    const step = nodes.reduce<NodeSize>((most, node) => ({ width: Math.max(most.width, node.width), height: Math.max(most.height, node.height) }), { width: 0, height: 0 });
    const middle = (index: number, side: number): number => index * (side + NODE_GAP) + side / 2;
    return cells.map((cell) => (cell === null ? null : { x: middle(cell[1], step.width), y: middle(cell[0], step.height) }));
  },
};

/** The cells of a block with as many columns as rows, or one more, filled row by row. */
function blockOf(n: number): GridCell[] {
  const across = Math.ceil(Math.sqrt(n));
  return Array.from({ length: n }, (_, i) => [Math.floor(i / across), i % across]);
}

/**
 * The cells two columns of the node table hold, one per node. A node that
 * misses either one has no cell. A cell that is not a whole number and two
 * nodes in one cell are refused: neither can be drawn as the table says it.
 */
export function gridCellsOf(rows: readonly Row[], columns: { readonly row: string; readonly column: string }): GridCell[] {
  const taken = new Set<string>();
  const readers = [columns.row, columns.column].map((name) => ({ name, read: cellReader(name) }));
  return rows.map((row) => {
    const [down, across] = readers.map(({ name, read }) => {
      const cell = read(row);
      if (cell === null || cell === undefined) return null;
      if (Number.isSafeInteger(cell)) return cell as number;
      throw new LayoutError(`the layout "grid" reads whole numbers from column "${name}", and one cell holds ${typeof cell === 'string' ? JSON.stringify(cell) : cellString(cell)}; write a whole number, or leave the cell empty for a node with no place`);
    });
    if (down === null || across === null) return null;
    const cell = `${down!} ${across!}`;
    if (taken.has(cell)) throw new LayoutError(`the layout "grid" finds two nodes at "${columns.row}" ${down!} and "${columns.column}" ${across!}, and one would hide the other; give one of them another cell, or leave its cells empty`);
    taken.add(cell);
    return [down!, across!];
  });
}
