/**
 * THE ROLLUP: a number from another table, on each row of mine. The mirror of
 * `../../bringOver/index.ts`: there many rows each fetch one value, here one
 * row sums up the many that point at it. The rules are in `./README.md`.
 */
import type { FlowChart } from 'footprintjs';
import { flowChart } from '../../engine/index.js';
import type { BringOverCounts, BringOverJoin } from '../../../analysis/bringOver/columns.js';
import { noJoinColumnProblem, wrongTableProblem } from '../../../analysis/bringOver/validate.js';
import type { DataRow } from '../../statistics/index.js';
import { defineAnalysis } from '../../making/index.js';
import type { ColumnsOutput } from '../../../analysis/types.js';
import type { DefinedAnalysis } from '../../making/index.js';
import { columnar, foldOnce } from '../../../data/fold.js';
import { cellOf } from '../../../data/rowRecord.js';
import { silenceOfDecl, silenceOfNothing, type TableSilence } from '../../../data/silence.js';
import type { NamedColumn } from '../../../data/types.js';
import type { AbsenceDecl } from '../../../def/types.js';
import { absenceRefusal, chartKeys, OUTPUT_TYPE } from '../analysis.js';
import { readsOf } from '../../../derive/reads.js';
import { foldsIn, groupLanesOf } from '../groups.js';
import { judgeGroupFilter } from '../../../derive/judge.js';
import { measureProblems, opsRefusal } from '../measures.js';
import { rowsOver, rowsOverColumns } from '../rows.js';
import type { DeriveType, Expr, Measure } from '../../../derive/types.js';
import { OPS_VERSION } from '../../../derive/types.js';
import { compile } from '../../../derive/walk.js';
import { relationFollowed, unsettledProblem } from '../../../derive/rollup/relation.js';
import { tiedRows } from './ties.js';

/** What a rollup record says, plus what the def layer hands in beside it. */
export interface RollupOptions {
  /** The table WRITTEN: one value for each of its rows. */
  readonly table: string;
  /** The table READ: the one whose rows point at mine. */
  readonly from: string;
  /** The column of `from` that points at `table`. Needed only when more than one does. */
  readonly by?: string;
  /** The measures an aggregate takes, over the rows tied to one row of mine. */
  readonly measures: readonly Measure[];
  /** Which rows of `from` count. Absent means every row handed in. */
  readonly where?: Expr;
  /** The op-vocabulary version the trees are written against. Absent means 1. */
  readonly ops?: number;
  /** The declared relations pointing from `from` at `table`, resolved by the def layer. */
  readonly joins?: readonly BringOverJoin[];
  /** The absence vocabulary `from` declares. */
  readonly absence?: AbsenceDecl | readonly AbsenceDecl[];
  /** Default `rollup:<table>:<from>`. */
  readonly id?: string;
}

/** The columns, and how many rows over there were tied to a row here. */
export interface RollupOutput extends ColumnsOutput {
  readonly tied: BringOverCounts;
}

/** What the chart is handed: the columns the measures read, and which row of mine each row is tied to. */
interface RollupInput {
  readonly columns: Readonly<Record<string, readonly unknown[]>>;
  readonly rows: number;
  /** For each row over there the position of my row, or `null` for a row tied to none. */
  readonly tiedTo: readonly (number | null)[];
  /** How many rows of mine there are. */
  readonly mine: number;
}

function buildRollupChart(measures: readonly Measure[], stem: string, silence: TableSilence): FlowChart {
  const { arg, held } = chartKeys(stem);
  return flowChart<Record<string, unknown>>(
    'load the rows over there and the row each is tied to',
    (scope) => {
      scope.$setValue(held, scope.$getArgs<Record<string, RollupInput>>()[arg]!);
    },
    'load',
  )
    .addFunction(
      'roll them up onto each row',
      (scope) => {
        const input = scope.$getValue(held) as RollupInput;
        const rows = rowsOverColumns(input.columns, input.rows, silence);
        const lanes = groupLanesOf(measures.map((measure) => measure.expr), rows, (at) => input.tiedTo[at]!, input.mine);
        measures.forEach((measure, at) => scope.$setValue(measure.as, lanes[at]!));
        const skipped = input.tiedTo.filter((row) => row === null).length;
        const tied: BringOverCounts = { total: input.rows, counted: input.rows - skipped, skipped };
        scope.$setValue(tiedKey(stem), tied);
      },
      'rollup',
    )
    .build();
}

/** The key the counters are committed under, derived from every landed name so it can be none of them. */
const tiedKey = (stem: string): string => `${stem} tied`;

/**
 * A rollup as an analysis: `produces: 'columns'`, `reads` the table that points
 * here, and lands one column for each measure, under the measure's own name, on
 * the table pointed at. It follows one relation (`../../../derive/rollup/relation.ts`).
 *
 * ```ts
 * relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
 * analyses: { lent: { builtin: 'rollup', table: 'books', from: 'loans', measures: [{ as: 'loans', expr: { op: 'count', args: [{ col: 'day' }] } }] } },
 * // every book now holds `loans`; a book nobody took holds 0
 * ```
 */
export function rollupAnalysis(opts: RollupOptions): DefinedAnalysis<readonly DataRow[], RollupOutput> {
  const { table, from, by, measures, where } = opts;
  const joins = opts.joins ?? [];
  const join = relationFollowed(by, joins);
  const ops = opts.ops ?? 1;
  const id = opts.id ?? `rollup:${table}:${from}`;
  const silence = opts.absence === undefined ? silenceOfNothing() : silenceOfDecl(opts.absence);
  const reads = measures.reduce<string[]>((into, measure) => readsOf(measure.expr, into), []);
  const stem = measures.map((measure) => measure.as).join(' ');
  /** What the judge computed, kept for the write; absent on a replay, which re-performs without judging. */
  const computed = new Map<string, DeriveType>();

  /** What is wrong with the declaration alone, whatever the tables hold. */
  const unusable = (): string | undefined => {
    if (ops !== OPS_VERSION) return opsRefusal('this rollup', ops);
    return join === undefined ? unsettledProblem({ id, table, from, by }, joins) : undefined;
  };

  const judgeFrom = (told: readonly NamedColumn[]): string[] => {
    computed.clear();
    // a table without rows may be able to show no column: what needs none is judged all the same, and a count of nothing is an honest 0
    const columns = told.length === 0 ? undefined : told;
    const lacks = (name: string): boolean => columns !== undefined && !columns.some((column) => column.name === name);
    const problems = join !== undefined && lacks(join.column) ? [noJoinColumnProblem(id, join.column, from, told.map((column) => column.name))] : [];
    const filter = where === undefined ? undefined : judgeGroupFilter(where, from, columns, 'where');
    if (filter?.ok === false) problems.push(filter.problem);
    problems.push(...measureProblems(measures, { act: 'a rollup', holder: `table "${table}"`, over: { groupBy: [] }, groups: [] }, from, columns, computed));
    for (const field of silence.stateColumns) if (lacks(field)) problems.push(absenceRefusal('this rollup', field, from, told));
    return problems;
  };

  return defineAnalysis<readonly DataRow[], RollupOutput>({
    id,
    kind: 'transform',
    produces: 'columns',
    // the one column read HERE is the key the others point at
    inputs: join === undefined ? [] : [{ column: join.key, role: 'identifier' }],
    reads: [from],
    refusalTaxonomy: 'derive',
    judgeTable: (readTable, columns) => {
      if (readTable !== table) return [wrongTableProblem(id, table, readTable)];
      const problem = unusable();
      if (problem !== undefined) return [problem];
      const { key } = join!;
      const held = columns.map((column) => column.name);
      return held.includes(key) ? [] : [noJoinColumnProblem(id, key, table, held)];
    },
    judgeRelated: (_from, columns) => judgeFrom(columns),
    build: () => {
      // WHY here as well as in the judge: a replay re-performs without judging, and with no relation settled it would land nothing and say nothing
      const problem = unusable();
      if (problem !== undefined) throw new Error(problem);
      return buildRollupChart(measures, stem, silence);
    },
    toRunInput: (rows, related) => {
      const { column, key } = join!; // `build` came first, and threw when none was settled
      const there = related[from]!;
      const all = rowsOver(there, silence);
      const holds = where === undefined ? undefined : compile(where);
      const counting = there.filter((_, at) => foldsIn(holds, all.at(at)));
      const read = rowsOver(counting, silence);
      const input: RollupInput = {
        columns: foldOnce(counting, { c: columnar([...reads, ...silence.stateColumns]) }).c,
        rows: counting.length,
        // read under the absence law, so a tie its own row does not vouch for is none, as an aggregate puts such a row in no group
        tiedTo: tiedRows(
          rows.map((row) => cellOf(row, key)),
          counting.map((_, at) => read.at(at)(column)),
          { id, table, key, from, column },
        ),
        mine: rows.length,
      };
      return { [chartKeys(stem).arg]: input };
    },
    readOutput: ({ snapshot }) => ({
      ok: true,
      output: {
        as: 'columns',
        table,
        columns: Object.fromEntries(
          measures.map(({ as }) => {
            const type = computed.get(as);
            return [as, { type: type === undefined ? ('unknown' as const) : OUTPUT_TYPE[type] }] as const;
          }),
        ),
        tied: snapshot.sharedState[tiedKey(stem)] as RollupOutput['tied'],
      },
    }),
  });
}
