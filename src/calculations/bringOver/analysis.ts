import type { FlowChart } from 'footprintjs';
import { flowChart } from '../engine/index.js';
import { type BringOverWork, bringOverColumns, type BringOverJoin, broughtColumnNames } from '../../analysis/bringOver/columns.js';
import type { ColumnsOutput, RelatedRows } from '../../analysis/types.js';
import type { DefinedAnalysis, ReadContext } from '../making/index.js';
import type { DataRow } from '../statistics/index.js';
import { defineAnalysis } from '../making/index.js';
import { bringOverProblems, missingColumnProblems, refuseMissingColumns, refuseNotUnique } from '../../analysis/bringOver/validate.js';
import { rowFromEntries, cellOf } from '../../data/rowRecord.js';

// ─────────────────────────────────────────────────────────────────────────────
// The chart — the two stages every analysis here has.
// ─────────────────────────────────────────────────────────────────────────────

/** The suffix on the key the counters are committed under. Named once: a test and a reader both look for it. */
export const COUNTS_SUFFIX = ' brought';

/**
 * The three keys the chart uses beside the columns it writes, DERIVED from
 * those column names so none of them can collide with one.
 *
 * footprintjs guards an input key as readonly and throws on a colliding write,
 * and the committed keys here have to BE the column names — that is what
 * `writeColumns` reads the values back off. Deriving the rest from the whole
 * list is the trick `../formula/analysis.ts` and `../layout/analysis.ts` both use, for the same reason.
 */
function chartKeys(produced: readonly string[]): { arg: string; held: string; counts: string } {
  const stem = produced.join(' ');
  return { arg: `${stem} input`, held: `${stem} loaded`, counts: `${stem}${COUNTS_SUFFIX}` };
}

/** The type a brought column is DECLARED as: numbers where every cell is one, text otherwise. Sniffed, because the cells came from another table. */
function broughtType(cells: readonly unknown[]): 'float' | 'string' {
  return cells.every((cell) => cell === null || (typeof cell === 'number' && Number.isFinite(cell))) ? 'float' : 'string';
}

function buildBringOverChart(produced: readonly string[]): FlowChart {
  const { arg, held, counts } = chartKeys(produced);
  return flowChart<Record<string, unknown>>(
    'load the rows and the table they point at',
    (scope) => {
      const args = scope.$getArgs<Record<string, BringOverWork>>();
      scope.$setValue(held, args[arg]!);
    },
    'load',
  )
    .addFunction(
      'bring the columns over',
      (scope) => {
        const brought = bringOverColumns(scope.$getValue(held) as BringOverWork);
        // Plain arrays: `writeColumns` lands what `Array.isArray` accepts.
        for (const name of produced) scope.$setValue(name, [...brought.values[name]!]);
        // THE COUNTERS RIDE THE TRACE, not a console line: how many rows the
        // answer really covers is part of the answer.
        scope.$setValue(counts, brought.counts);
      },
      'bringOver',
    )
    .build();
}

// ─────────────────────────────────────────────────────────────────────────────
// The analysis.
// ─────────────────────────────────────────────────────────────────────────────

/** Everything a declared bringOver may say, plus the joins the def layer resolves for it. */
export interface BringOverOptions {
  /** The table WRITTEN — the one holding the pointing columns. Default `edges`. */
  readonly table?: string;
  /** The related table READ. Default `nodes`. */
  readonly from?: string;
  /** The columns fetched from it. Default `x` / `y`. */
  readonly columns?: readonly string[];
  /**
   * The ties to follow. NOT part of the record: the def layer reads them off
   * the declared relations, so what is brought over is what was declared.
   * Empty is a real answer — "no relation points that way" — and is refused in
   * a sentence at the door rather than by producing nothing.
   */
  readonly joins?: readonly BringOverJoin[];
  /** Default `bring:<table>:<from>`. */
  readonly id?: string;
}

/**
 * Columns fetched across a declared relation, as a declared analysis:
 * `produces: 'columns'`, `reads` the related table, and lands one column per
 * join × fetched pair on the written table.
 *
 * ```ts
 * relations: [
 *   { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } },
 *   { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' } },
 * ],
 * analyses: { ends: { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'y'] } },
 * ```
 *
 * lands `source_x`, `source_y`, `target_x` and `target_y` — so an edge mark
 * finds both of its endpoints in its own row, with no lookup at read time.
 */
export function bringOverAnalysis(opts: BringOverOptions = {}): DefinedAnalysis<readonly DataRow[], ColumnsOutput> {
  const table = opts.table ?? 'edges';
  const from = opts.from ?? 'nodes';
  const columns = opts.columns ?? ['x', 'y'];
  const joins = opts.joins ?? [];
  const id = opts.id ?? `bring:${table}:${from}`;
  const produced = broughtColumnNames(joins, columns);
  const { arg } = chartKeys(produced);

  return defineAnalysis<readonly DataRow[], ColumnsOutput>({
    id,
    kind: 'transform',
    produces: 'columns',
    // The columns READ on this table are the ones that point across; the
    // fetched ones belong to the other table and are named by `reads`.
    // `identifier`: these are the FOREIGN KEYS, the columns that point across
    // to the other table's identity. Nothing is grouped by them.
    inputs: joins.map((join) => ({ column: join.column, role: 'identifier' as const })),
    reads: [from],
    judgeTable: (readTable, tableColumns) => bringOverProblems(id, table, from, joins, columns, readTable, tableColumns),
    judgeRelated: (_from, related) => missingColumnProblems(id, from, columns, related),
    build: () => buildBringOverChart(produced),
    toRunInput: (rows, related: RelatedRows) => {
      // WHY `?? []`: the key is here — `run` refuses an invocation that brought
      // no rows for a table this def declared (that is what `reads` is), and a
      // table read as empty arrives as an empty array — so "nothing over there"
      // is one case, and the counters are where it shows.
      const source = related[from] ?? [];
      refuseMissingColumns(id, from, columns, source);
      refuseNotUnique(id, from, joins, source);
      const keys = [...new Set(joins.map((join) => join.key))];
      const work: BringOverWork = {
        joins,
        columns,
        // Narrowed on the way in: what is committed is what the fold reads, and
        // no more — a commit is a copy, and copying two whole tables to read
        // four columns of them is a cost nobody asked for.
        rows: rows.map((row) => rowFromEntries(joins.map((join) => [join.column, cellOf(row, join.column) ?? null]))),
        related: source.map((row) => rowFromEntries([...keys, ...columns].map((name) => [name, cellOf(row, name) ?? null]))),
      };
      return { [arg]: work };
    },
    readOutput: ({ snapshot }: ReadContext<readonly DataRow[]>) => ({
      ok: true,
      output: {
        as: 'columns',
        table,
        columns: Object.fromEntries(produced.map((name) => [name, { type: broughtType(snapshot.sharedState[name] as readonly unknown[]) }])),
      },
    }),
  });
}
