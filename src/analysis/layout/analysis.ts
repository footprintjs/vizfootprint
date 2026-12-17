import {
  type GraphColumns,
  type LayoutAlgorithm,
  DEFAULT_GRAPH_COLUMNS,
  LAYOUT_DEFAULT_SEED,
  LAYOUT_DEFAULT_ITERATIONS,
} from './contract.js';
import { type FlowChart, flowChart } from 'footprintjs';
import { adjacencyOf, distancesOf } from './graph.js';
import { place } from './place.js';
import type { AnalysisModule, ColumnsOutput, RelatedRows } from '../types.js';
import type { DataRow } from '../builtins.js';
import { defineAnalysis } from '../defineAnalysis.js';
import { cellOf } from '../../data/rowRecord.js';

// ─────────────────────────────────────────────────────────────────────────────
// The analysis — the three phases, as a flowchart that writes two columns.
// ─────────────────────────────────────────────────────────────────────────────

/** The node, as the chart is handed it: a key and the position it already had. */
type ChartNode = { key: string; x: number | null; y: number | null };

/** The edge, as the chart is handed it: two node keys, normalized. */
type ChartEdge = { from: string; to: string };

/** What one run of the chart works over. Plain data — it is committed, and a commit is frozen. */
type LayoutChartInput = {
  nodes: ChartNode[];
  edges: ChartEdge[];
  seed: number;
  iterations: number;
};

/** The chart's own column names for the normalized rows above. */
const CHART_COLUMNS: GraphColumns = Object.freeze({ key: 'key', from: 'from', to: 'to' });

/**
 * The two keys the chart uses beside the two columns it writes, DERIVED from
 * those column names so neither can collide with them.
 *
 * footprintjs guards an input key as readonly and throws on a colliding write,
 * and the committed keys here have to BE the column names — that is what
 * `writeColumns` reads the values back off. Deriving both from the pair of
 * names is the same trick `formula.ts` uses, for the same reason.
 */
function chartKeys(xColumn: string, yColumn: string): { arg: string; held: string } {
  return { arg: `${xColumn} ${yColumn} input`, held: `${xColumn} ${yColumn} loaded` };
}

/** A cell as a coordinate: a real number, or `null` for "this node has no position yet". */
function coordinateOf(cell: unknown): number | null {
  return typeof cell === 'number' && Number.isFinite(cell) ? cell : null;
}

/**
 * The chart: load, then compute — the two stages every analysis here has.
 *
 * The three phases run inside the second stage because they are one
 * computation: the adjacency is the distances' input and the distances are the
 * placement's, and splitting them into stages would commit two intermediate
 * matrices to say nothing a reader wants.
 */
function buildLayoutChart(xColumn: string, yColumn: string): FlowChart {
  const { arg, held } = chartKeys(xColumn, yColumn);
  return flowChart<Record<string, unknown>>(
    'load the nodes and the ties between them',
    (scope) => {
      const args = scope.$getArgs<Record<string, LayoutChartInput>>();
      scope.$setValue(held, args[arg]!);
    },
    'load',
  )
    .addFunction(
      'lay the graph out',
      (scope) => {
        const input = scope.$getValue(held) as LayoutChartInput;
        const adjacency = adjacencyOf(input.nodes, input.edges, CHART_COLUMNS);
        const distances = distancesOf(adjacency);
        const n = distances.n;
        const x0 = new Float64Array(n).fill(Number.NaN);
        const y0 = new Float64Array(n).fill(Number.NaN);
        const anchored = new Float64Array(n);
        for (let i = 0; i < n; i += 1) {
          const node = input.nodes[i]!;
          if (node.x === null || node.y === null) continue;
          // THE MENTAL MAP: a node that already has a position keeps it, and is
          // therefore both the warm start AND a pin.
          x0[i] = node.x;
          y0[i] = node.y;
          anchored[i] = 1;
        }
        const placed = place({ distances, seed: input.seed, iterations: input.iterations, x0, y0, anchored });
        // Plain arrays: `writeColumns` lands what `Array.isArray` accepts, and
        // a typed array is not that.
        scope.$setValue(xColumn, Array.from(placed.x));
        scope.$setValue(yColumn, Array.from(placed.y));
      },
      'layout',
    )
    .build();
}

/** Everything a declared layout may say. The record's fields, plus the three column names. */
export interface LayoutOptions {
  /** Which algorithm. One today — the record still names it, so the act says what it did. */
  readonly algo?: LayoutAlgorithm;
  /** The nodes table: the one read whole, and the one the columns are written onto. Default `nodes`. */
  readonly table?: string;
  /** The related table holding the ties. Default `edges`. */
  readonly edges?: string;
  /** The nodes table's key column. Default `id`. */
  readonly key?: string;
  /** The edges table's two endpoint columns. Default `source` / `target`. */
  readonly from?: string;
  readonly to?: string;
  /** The seed. Data, like everything else here. Default {@link LAYOUT_DEFAULT_SEED}. */
  readonly seed?: number;
  /** How many SGD passes. Default {@link LAYOUT_DEFAULT_ITERATIONS}. */
  readonly iterations?: number;
  /** The columns written. Default `x` / `y`. */
  readonly xColumn?: string;
  readonly yColumn?: string;
  /** Default `layout:<algo>:<table>`. */
  readonly id?: string;
}

/**
 * A stress layout as a declared analysis: `produces: 'columns'`, `reads` the
 * edges table, and lands `x` and `y` at the act's own slot.
 *
 * ```ts
 * analyses: { map: { builtin: 'layout', algo: 'stress', table: 'nodes', edges: 'edges' } }
 * ```
 *
 * The edges arrive because a DECLARED RELATION joins the two tables — the
 * permission `reads` is judged against (`../../def/README.md`, law 6). Without it
 * the act does not happen and the session says which relation to declare.
 */
export function layoutAnalysis(opts: LayoutOptions = {}): AnalysisModule<readonly DataRow[], ColumnsOutput> {
  const algo = opts.algo ?? 'stress';
  const table = opts.table ?? 'nodes';
  const edgeTable = opts.edges ?? 'edges';
  const cols: GraphColumns = {
    key: opts.key ?? DEFAULT_GRAPH_COLUMNS.key,
    from: opts.from ?? DEFAULT_GRAPH_COLUMNS.from,
    to: opts.to ?? DEFAULT_GRAPH_COLUMNS.to,
  };
  const seed = opts.seed ?? LAYOUT_DEFAULT_SEED;
  const iterations = opts.iterations ?? LAYOUT_DEFAULT_ITERATIONS;
  const xColumn = opts.xColumn ?? 'x';
  const yColumn = opts.yColumn ?? 'y';

  return defineAnalysis<readonly DataRow[], ColumnsOutput>({
    id: opts.id ?? `layout:${algo}:${table}`,
    kind: 'transform',
    produces: 'columns',
    inputs: [
      // `identifier`, not `group`: this column is the node's IDENTITY — what the
      // edges join on — and a graph reader reads "group" as a clustered layout.
      { column: cols.key, role: 'identifier' },
      // The warm start reads its OWN previous output. Present only once an
      // earlier act has landed it, which is exactly when it is read.
      { column: xColumn, role: 'x' },
      { column: yColumn, role: 'y' },
    ],
    reads: [edgeTable],
    honesty: { minPoints: 2, notes: 'a graph of fewer than two nodes has no distances to fit' },
    // R14 pre-run gate: one node has nothing to be laid out against.
    precheck: (rows) =>
      rows.length < 2 ? { ok: false, reason: 'degenerate-fit', n: rows.length, fitDegenerate: true } : undefined,
    build: () => buildLayoutChart(xColumn, yColumn),
    toRunInput: (rows, related: RelatedRows) => {
      const nodes: ChartNode[] = rows.map((row) => ({
        key: String(cellOf(row, cols.key) ?? ''),
        x: coordinateOf(cellOf(row, xColumn)),
        y: coordinateOf(cellOf(row, yColumn)),
      }));
      // WHY `?? []`: the key is here — `run` refuses an invocation that brought
      // no rows for a table this def declared (that is what `reads` is), and an
      // edges table read as empty arrives as an empty array anyway — so an
      // edgeless graph is one case, not two, and the counters are where it shows.
      const ties = related[edgeTable] ?? [];
      const edges: ChartEdge[] = ties.map((tie) => ({
        from: String(cellOf(tie, cols.from) ?? ''),
        to: String(cellOf(tie, cols.to) ?? ''),
      }));
      return { [chartKeys(xColumn, yColumn).arg]: { nodes, edges, seed, iterations } satisfies LayoutChartInput };
    },
    readOutput: () => ({
      ok: true,
      output: { as: 'columns', table, columns: { [xColumn]: { type: 'float' }, [yColumn]: { type: 'float' } } },
    }),
  });
}
