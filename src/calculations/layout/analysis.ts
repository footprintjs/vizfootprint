import type { FlowChart } from 'footprintjs';
import { flowChart } from '../engine/index.js';
import type { ColumnInfo } from '../../data/types.js';
import type { DataRow } from '../statistics/index.js';
import { defineAnalysis } from '../making/index.js';
import type { ColumnsOutput, RelatedRows } from '../../analysis/types.js';
import type { DefinedAnalysis } from '../making/index.js';
import {
  type GraphColumns,
  type LayoutAlgorithm,
  DEFAULT_GRAPH_COLUMNS,
  PLACE_COLUMNS,
  LAYOUT_DEFAULT_SEED,
  LAYOUT_DEFAULT_ITERATIONS,
  LAYOUT_ALGORITHMS,
  LayoutError,
} from '../../analysis/layout/contract.js';
import { grid } from '../../analysis/layout/grid.js';
import { layered } from '../../analysis/layout/layered.js';
import { LAYOUT_OWN_OPTIONS, layoutOptionProblems } from '../../analysis/layout/options.js';
import { networkReading, stressReading, type Reading } from './reading.js';
import { DEFAULT_NODE_SIZE, isNodeSide } from '../../analysis/layout/sizes.js';
import { placesOf, turnOver, type NetworkLayout } from '../../analysis/layout/slot.js';
import { stress } from '../../analysis/layout/stress.js';

// ─────────────────────────────────────────────────────────────────────────────
// The analysis: read the two tables, run one layout, write two columns.
// ─────────────────────────────────────────────────────────────────────────────

/** The layouts a record may name. */
const BUILT_IN: Readonly<Record<LayoutAlgorithm, NetworkLayout>> = { stress, layered, grid };

/** The suffix on the key the counts of the rows left out are committed under. Named once: a test and a reader both look for it. */
export const OMITTED_SUFFIX = ' omitted';

/**
 * The keys the chart uses beside the two columns it writes, DERIVED from
 * those column names so none can collide with them.
 *
 * footprintjs guards an input key as readonly and throws on a colliding write,
 * and the committed keys here have to BE the column names — that is what
 * `writeColumns` reads the values back off. Deriving them from the pair of
 * names is the same trick `../formula/analysis.ts` uses, for the same reason.
 */
function chartKeys(xColumn: string, yColumn: string): { arg: string; held: string; omitted: string } {
  const stem = `${xColumn} ${yColumn}`;
  return { arg: `${stem} input`, held: `${stem} loaded`, omitted: `${stem}${OMITTED_SUFFIX}` };
}

/**
 * The chart: load, then compute — the two stages every analysis here has.
 *
 * A layout runs whole inside the second stage: splitting its phases into
 * stages would commit intermediate results to say nothing a reader wants.
 * Whichever layout ran, its answer goes ONE way into the columns: judged by
 * `placesOf`, turned over, and written on the row each node came from.
 */
function buildLayoutChart<Held>(layout: NetworkLayout, reading: Reading<Held>, xColumn: string, yColumn: string): FlowChart {
  const { arg, held, omitted } = chartKeys(xColumn, yColumn);
  return flowChart<Record<string, unknown>>(
    'load the nodes and the ties between them',
    (scope) => {
      const args = scope.$getArgs<Record<string, Held>>();
      scope.$setValue(held, args[arg]!);
    },
    'load',
  )
    .addFunction(
      'lay the graph out',
      (scope) => {
        const placing = reading.placing(scope.$getValue(held) as Held);
        const x = new Array<number | null>(placing.rows).fill(null);
        const y = new Array<number | null>(placing.rows).fill(null);
        placesOf(layout, placing.input).forEach((place, i) => {
          if (place === null) return;
          const row = placing.rowOf[i]!;
          x[row] = place.x;
          y[row] = turnOver(place.y);
        });
        scope.$setValue(xColumn, x);
        scope.$setValue(yColumn, y);
        // THE COUNTS RIDE THE TRACE, as `bringOver`'s do: how many rows the map covers is part of the answer.
        if (placing.omitted !== undefined) scope.$setValue(omitted, placing.omitted);
      },
      'layout',
    )
    .build();
}

/** Everything a declared layout may say, and what only code can: a layout of your own. */
export interface LayoutOptions {
  /** Which built-in layout. Default `stress`. */
  readonly algo?: LayoutAlgorithm;
  /** Experimental. A layout of your own, in place of `algo`. */
  readonly layout?: NetworkLayout;
  /** Experimental. Plain data for `layout`, which gets a copy of it for each run. */
  readonly options?: Readonly<Record<string, unknown>>;
  /** Experimental. Do the edges point from `from` to `to`? Handed to `layout`. Default `false`. */
  readonly directed?: boolean;
  /** The nodes table: the one read whole, and the one the columns are written onto. Default `nodes`. */
  readonly table?: string;
  /** The related table holding the ties. Default `edges`. */
  readonly edges?: string;
  /** The nodes table's key column. Default `id`. */
  readonly key?: string;
  /** The edges table's two endpoint columns. Default: `ends`, else `source` / `target`. */
  readonly from?: string;
  readonly to?: string;
  /** The ends the relations declare. NOT part of the record: the def layer reads them off the relations. */
  readonly ends?: { readonly source: string; readonly target: string };
  /** `stress` only. The seed. Data, like everything else here. Default {@link LAYOUT_DEFAULT_SEED}. */
  readonly seed?: number;
  /** `stress` only. How many SGD passes. Default {@link LAYOUT_DEFAULT_ITERATIONS}. */
  readonly iterations?: number;
  /** Not `stress`. The box of every node, in the unit of the positions. Default 128 by 48. */
  readonly width?: number;
  readonly height?: number;
  /** `grid` only. The nodes table's columns holding each node's row and column number. Default: row order. */
  readonly row?: string;
  readonly column?: string;
  /** The columns written. Default `x` / `y`. */
  readonly xColumn?: string;
  readonly yColumn?: string;
  /** Default `layout:<algo>:<table>`. */
  readonly id?: string;
}

/** The layout the options name and the options of its own it takes, or a refusal when the two do not fit. */
function chosenLayout(opts: LayoutOptions): NetworkLayout {
  if (opts.layout !== undefined && opts.algo !== undefined) throw new LayoutError(`name "algo" or bring a "layout", not both: this names "${opts.algo}" and brings "${opts.layout.name}"`);
  const algo = opts.algo ?? 'stress';
  if (!Object.hasOwn(BUILT_IN, algo)) throw new LayoutError(`there is no layout "${String(algo)}"; the layouts are ${LAYOUT_ALGORITHMS.join(', ')}`);
  const layout = opts.layout ?? BUILT_IN[algo];
  if (opts.layout === undefined && opts.options !== undefined) throw new LayoutError(`"options" go to a "layout" of your own, and this names "${algo}"`);
  const own = opts.layout === undefined ? LAYOUT_OWN_OPTIONS[algo] : ['width', 'height'];
  const problems = layoutOptionProblems(layout.name, own, opts as Readonly<Record<string, unknown>>).map(([option, problem]) => `"${option}" ${problem}`);
  for (const side of ['width', 'height'] as const) {
    if (opts[side] !== undefined && !isNodeSide(opts[side])) problems.push(`"${side}" must be a number above 0, and it is ${String(opts[side])}`);
  }
  if (problems.length > 0) throw new LayoutError(problems.join('; '));
  return layout;
}

/**
 * The options of a host's own layout, copied when they are declared: a replay
 * runs the same module, so it must lay out by the options the act had.
 */
function plainOptions(name: string, options: Readonly<Record<string, unknown>> = {}): Readonly<Record<string, unknown>> {
  try {
    return structuredClone(options);
  } catch (error) {
    throw new LayoutError(`the "options" of the layout "${name}" must be plain data, and these cannot be copied (${(error as Error).message}); keep a function in the layout itself`);
  }
}

/**
 * A layout as a declared analysis: `produces: 'columns'`, `reads` the edges
 * table, and lands `x` and `y` at the act's own slot.
 *
 * ```ts
 * analyses: { map: { builtin: 'layout', algo: 'layered', table: 'nodes', edges: 'edges' } }
 * ```
 *
 * The edges arrive because a DECLARED RELATION joins the two tables — the
 * permission `reads` is judged against (`../../def/README.md`, law 6). Without it
 * the act does not happen and the session says which relation to declare.
 */
export function layoutAnalysis(opts: LayoutOptions = {}): DefinedAnalysis<readonly DataRow[], ColumnsOutput> {
  const layout = chosenLayout(opts);
  const table = opts.table ?? 'nodes';
  const edgeTable = opts.edges ?? 'edges';
  const id = opts.id ?? `layout:${layout.name}:${table}`;
  const cols: GraphColumns = {
    key: opts.key ?? DEFAULT_GRAPH_COLUMNS.key,
    from: opts.from ?? opts.ends?.source ?? DEFAULT_GRAPH_COLUMNS.from,
    to: opts.to ?? opts.ends?.target ?? DEFAULT_GRAPH_COLUMNS.to,
  };
  const xColumn = opts.xColumn ?? PLACE_COLUMNS.x;
  const yColumn = opts.yColumn ?? PLACE_COLUMNS.y;
  const byDistance = layout === stress;
  const cells = opts.row === undefined || opts.column === undefined ? undefined : { row: opts.row, column: opts.column };
  const options = plainOptions(layout.name, opts.options);

  const run = <Held>(reading: Reading<Held>) => ({
    build: () => buildLayoutChart(layout, reading, xColumn, yColumn),
    // WHY `?? []`: the key is here — `run` refuses an invocation that brought
    // no rows for a table this def declared (that is what `reads` is), and an
    // edges table read as empty arrives as an empty array anyway — so an
    // edgeless graph is one case, not two, and the counters are where it shows.
    toRunInput: (rows: readonly DataRow[], related: RelatedRows) => ({ [chartKeys(xColumn, yColumn).arg]: reading.hold(rows, related[edgeTable] ?? []) }),
  });

  /** What the options say against the relations and against the table, before anything moves. */
  const judge = (readTable: string, columns: readonly ColumnInfo[]): string[] => {
    const problems: string[] = [];
    if (opts.ends !== undefined && (cols.from !== opts.ends.source || cols.to !== opts.ends.target)) {
      problems.push(
        `analysis "${id}" runs its edges from "${cols.from}" to "${cols.to}", and the relations of "${edgeTable}" declare "${opts.ends.source}" the source and "${opts.ends.target}" the target; ` +
          `remove "from" and "to" from the analysis, or change the ends on the relations`,
      );
    }
    for (const [option, name] of Object.entries(cells ?? {})) {
      if (!columns.some((column) => column.name === name)) {
        problems.push(`analysis "${id}" reads its ${option} numbers from column "${name}", which table "${readTable}" does not have; the columns are ${columns.map((column) => column.name).join(', ')}`);
      }
    }
    return problems;
  };

  return defineAnalysis<readonly DataRow[], ColumnsOutput>({
    id,
    kind: 'transform',
    produces: 'columns',
    inputs: [
      // `identifier`, not `group`: this column is the node's IDENTITY — what the
      // edges join on — and a graph reader reads "group" as a clustered layout.
      { column: cols.key, role: 'identifier' },
      // The warm start of `stress` reads its OWN previous output. Present only
      // once an earlier act has landed it, which is exactly when it is read.
      ...(byDistance ? ([{ column: xColumn, role: 'x' }, { column: yColumn, role: 'y' }] as const) : []),
      ...(cells ? ([{ column: cells.row, role: 'y' }, { column: cells.column, role: 'x' }] as const) : []),
    ],
    reads: [edgeTable],
    ...(byDistance && {
      honesty: { minPoints: 2, notes: 'a graph of fewer than two nodes has no distances to fit' },
      // R14 pre-run gate: one node has nothing to be laid out against.
      precheck: (rows: readonly DataRow[]) => (rows.length < 2 ? ({ ok: false, reason: 'degenerate-fit', n: rows.length, fitDegenerate: true } as const) : undefined),
    }),
    // Only when there is something to judge: asking reads the table's columns, and a plain `stress` never did.
    ...((opts.ends !== undefined || cells !== undefined) && { judgeTable: judge }),
    ...(byDistance
      ? run(stressReading(cols, { x: xColumn, y: yColumn }, opts.seed ?? LAYOUT_DEFAULT_SEED, opts.iterations ?? LAYOUT_DEFAULT_ITERATIONS))
      : run(
          networkReading({
            name: layout.name,
            columns: cols,
            directed: opts.ends !== undefined || opts.directed === true,
            size: { width: opts.width ?? DEFAULT_NODE_SIZE.width, height: opts.height ?? DEFAULT_NODE_SIZE.height },
            options,
            ...(cells && { cells }),
          }),
        )),
    readOutput: () => ({
      ok: true,
      output: { as: 'columns', table, columns: { [xColumn]: { type: 'float' }, [yColumn]: { type: 'float' } } },
    }),
  });
}
