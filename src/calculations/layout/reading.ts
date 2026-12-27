import type { Row } from '../../data/types.js';
import { cellOf } from '../../data/rowRecord.js';
import { networkOf, type Network } from '../../network/network.js';
import { LayoutError, type GraphColumns } from '../../analysis/layout/contract.js';
import { tiesByText } from '../../analysis/layout/graph.js';
import { gridCellsOf, type GridCell } from '../../analysis/layout/grid.js';
import { turnOver, type LayoutInput, type NodeSize } from '../../analysis/layout/slot.js';

/** What a layout is handed, and how its places go back to the rows of the node table. */
export interface Placing {
  readonly input: LayoutInput;
  /** How many rows the node table has. */
  readonly rows: number;
  /** The row each node came from. */
  readonly rowOf: readonly number[];
  /** What the reader left out, when it counts. */
  readonly omitted?: Network['omitted'];
}

/**
 * HOW ONE LAYOUT READS THE TWO TABLES. `hold` takes the rows and gives plain
 * data: the run commits it, and a commit is frozen, so it never holds a row.
 * `placing` turns that data into what the layout is handed.
 */
export interface Reading<Held> {
  hold(nodes: readonly Row[], edges: readonly Row[]): Held;
  placing(held: Held): Placing;
}

/** The node, as the chart is handed it: a key and the position it already had. */
type StressNode = { readonly key: string; readonly x: number | null; readonly y: number | null };

/** The edge, as the chart is handed it: two node keys, as text. */
type StressEdge = { readonly from: string; readonly to: string };

interface StressHeld {
  readonly nodes: readonly StressNode[];
  readonly edges: readonly StressEdge[];
  readonly seed: number;
  readonly iterations: number;
}

/** The column names of the normalized rows above. */
const HELD_COLUMNS: GraphColumns = Object.freeze({ key: 'key', from: 'from', to: 'to' });

/** A cell as a coordinate: a real number, or `null` for "this node has no position yet". */
function coordinateOf(cell: unknown): number | null {
  return typeof cell === 'number' && Number.isFinite(cell) ? cell : null;
}

/**
 * THE READER OF `stress`, kept as it was released: keys are matched as text
 * (`tiesByText`), every node row is a node, and a node that has a position in
 * the two columns starts there and stays there (THE MENTAL MAP).
 */
export function stressReading(cols: GraphColumns, at: { readonly x: string; readonly y: string }, seed: number, iterations: number): Reading<StressHeld> {
  return {
    hold: (nodes, edges) => ({
      nodes: nodes.map((row) => ({ key: String(cellOf(row, cols.key) ?? ''), x: coordinateOf(cellOf(row, at.x)), y: coordinateOf(cellOf(row, at.y)) })),
      edges: edges.map((tie) => ({ from: String(cellOf(tie, cols.from) ?? ''), to: String(cellOf(tie, cols.to) ?? '') })),
      seed,
      iterations,
    }),
    placing: (held) => ({
      input: {
        nodes: held.nodes.map(() => ({ width: 0, height: 0 })),
        edges: tiesByText(held.nodes, held.edges, HELD_COLUMNS).ties.map(edgeOf),
        directed: false,
        options: {
          seed: held.seed,
          iterations: held.iterations,
          start: held.nodes.map(({ x, y }) => (x === null || y === null ? null : { x, y: turnOver(y) })),
        },
      },
      rows: held.nodes.length,
      rowOf: held.nodes.map((_, i) => i),
    }),
  };
}

/** What a run holds of an edge is short, and a layout is handed its ends by name. */
const edgeOf = ([source, target]: readonly [number, number]): LayoutInput['edges'][number] => ({ source, target });

interface NetworkHeld {
  readonly rows: number;
  readonly rowOf: readonly number[];
  readonly edges: readonly (readonly [number, number])[];
  readonly omitted: Network['omitted'];
  readonly cells?: readonly GridCell[];
}

/** What the reader of every other layout needs. */
export interface NetworkReadingOptions {
  /** The layout's name, for its refusals. */
  readonly name: string;
  readonly columns: GraphColumns;
  readonly directed: boolean;
  readonly size: NodeSize;
  /** Plain data. The layout gets a copy for each run. */
  readonly options: Readonly<Record<string, unknown>>;
  /** The two columns a grid reads its cells from. */
  readonly cells?: { readonly row: string; readonly column: string };
}

/** THE READER OF EVERY OTHER LAYOUT: `networkOf`, whose refusal is said by the layout's name. */
export function networkReading({ name, columns, directed, size, options, cells }: NetworkReadingOptions): Reading<NetworkHeld> {
  return {
    hold: (nodeRows, edgeRows) => {
      const network = networkOf(nodeRows, edgeRows, { key: columns.key, source: columns.from, target: columns.to }, { directed });
      const rejected = 'rejected' in network ? network.rejected : network.typesDiffer;
      // edges that name their nodes in another type are in the data and would be missing on the map, so it is not drawn without them
      if (rejected !== undefined) throw new LayoutError(`the layout "${name}" cannot read this network: ${rejected}`);
      const { nodes, edges, omitted } = network as Network;
      return {
        rows: nodeRows.length,
        rowOf: nodes.map((node) => node.row),
        edges: edges.map(({ source, target }) => [source, target] as const),
        omitted,
        ...(cells && { cells: gridCellsOf(nodes.map((node) => nodeRows[node.row]!), cells) }),
      };
    },
    placing: ({ rows, rowOf, edges, omitted, cells: held }) => ({
      // copies: what the run committed is frozen, and a host's layout may sort what it is handed
      input: { nodes: rowOf.map(() => ({ ...size })), edges: edges.map(edgeOf), directed, options: held === undefined ? structuredClone(options) : { cells: held } },
      rows,
      rowOf,
      omitted,
    }),
  };
}
