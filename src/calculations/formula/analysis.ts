import { type FormulaNode, FormulaError } from '../../analysis/formula/grammar.js';
import type { FlowChart } from 'footprintjs';
import { flowChart } from '../engine/index.js';
import { type CellReader, evaluateWith, formulaColumnProblems } from './evaluate.js';
import { cellOf } from '../../data/rowRecord.js';
import type { ColumnsOutput } from '../../analysis/types.js';
import type { DefinedAnalysis } from '../making/index.js';
import type { DataRow } from '../statistics/index.js';
import { parseFormula } from '../../analysis/formula/parser.js';
import { defineAnalysis } from '../making/index.js';
import { foldOnce, columnar } from '../../data/fold.js';

// ── the analysis ─────────────────────────────────────────────────────────────

/** The type a formula's column is DECLARED as — the columns channel's own vocabulary, narrowed to what arithmetic can produce. */
export type FormulaColumnType = 'int' | 'float';

export interface FormulaOptions {
  /** The expression, in the grammar above. */
  readonly expression: string;
  /** The column it writes. A derived column may never take a source column's name — the session's own law judges that. */
  readonly name: string;
  /** The table the column is written into. Default `data`. */
  readonly table?: string;
  /** What the column is declared as. Default `float` — division is the point of a formula. */
  readonly type?: FormulaColumnType;
  /** Default `formula:<name>`. */
  readonly id?: string;
}

/** What the chart is handed: the columns the formula reads, and how many rows there are. */
interface FormulaInput {
  readonly columns: Readonly<Record<string, readonly unknown[]>>;
  readonly rows: number;
}

/**
 * The two keys this chart uses beside the column's own, both DERIVED from the
 * column name so neither can ever collide with it.
 *
 * footprintjs guards an input key as readonly and THROWS on a colliding write,
 * and the final committed key here has to BE the column's name (that is the key
 * `writeColumns` reads the values back off). A fixed arg name would therefore
 * break the day somebody derived a column called `rows`. Both of these are
 * strictly longer than the column name, and differ from each other, so no
 * column name can produce a collision.
 */
function chartKeys(column: string): { readonly arg: string; readonly held: string } {
  return { arg: `${column} input`, held: `${column} loaded` };
}

/**
 * The chart. Two stages, like every other analysis here: load, then walk.
 *
 * What it loads is **columns, not rows** — the arrays `columnar` folded out of
 * the table in one walk, and only for the columns the expression names. That is
 * smaller and faster than the whole table, but the reason it is written this way
 * is correctness: a value handed to the engine is COMMITTED, and a committed
 * value is frozen. Handing over the provider's own row objects would freeze the
 * table itself, and the next analysis to materialize a column into it would find
 * the rows unextensible. Fresh arrays of the cells are ours to give.
 */
function buildFormulaChart(node: FormulaNode, column: string): FlowChart {
  const { arg, held } = chartKeys(column);
  return flowChart<Record<string, unknown>>(
    'load the columns it reads',
    (scope) => {
      const args = scope.$getArgs<Record<string, FormulaInput>>();
      scope.$setValue(held, args[arg]!);
    },
    'load',
  )
    .addFunction(
      'evaluate the formula',
      (scope) => {
        const input = scope.$getValue(held) as FormulaInput;
        // ONE closure over a moving index, rather than one per row: the walker
        // reaches data only through this, so the columnar walk and the row door
        // are the same evaluation.
        let at = 0;
        // the reading law (../../data/rowRecord.ts): the columns came back through the scope as a plain object, which inherits `constructor`
        const read: CellReader = (name) => (cellOf(input.columns, name) as readonly unknown[] | undefined)?.[at];
        const values: (number | null)[] = [];
        for (at = 0; at < input.rows; at += 1) values.push(evaluateWith(node, read));
        scope.$setValue(column, values);
      },
      'formula',
    )
    .build();
}

/**
 * A formula as an analysis: `produces: 'columns'`, run row-wise over the table
 * it reads, landing ONE column at the act's own slot through the same path
 * every other columns-channel analysis uses.
 *
 * The expression is parsed HERE, once, before anything is built — an expression
 * that is not in the grammar throws {@link FormulaError} rather than reaching a
 * row. A record declared through the def never gets this far unparsed: the def
 * door parses it as part of validating the record, so a person reads a sentence
 * and not a stack trace.
 */
export function formulaAnalysis(opts: FormulaOptions): DefinedAnalysis<readonly DataRow[], ColumnsOutput> {
  const parsed = parseFormula(opts.expression);
  if (!parsed.ok) throw new FormulaError(parsed.problem);
  const column = opts.name;
  const table = opts.table ?? 'data';
  const type = opts.type ?? 'float';
  return defineAnalysis<readonly DataRow[], ColumnsOutput>({
    id: opts.id ?? `formula:${column}`,
    kind: 'transform',
    produces: 'columns',
    inputs: parsed.columns.map((name) => ({ column: name, role: 'value' })),
    // JUDGE BEFORE ANYTHING MOVES: the session asks this the moment the act is
    // declared, with the columns visible at the cursor — so a formula over a
    // column this table does not have, or holds as text, is a sentence and no
    // commit, rather than a column of nulls nobody asked for.
    judgeTable: (readTable, columns) => formulaColumnProblems(opts.expression, parsed.columns, readTable, columns),
    build: () => buildFormulaChart(parsed.node, column),
    // ONE walk of the table, folding out only the columns the formula names.
    toRunInput: (rows) => ({
      [chartKeys(column).arg]: { columns: foldOnce(rows, { c: columnar(parsed.columns) }).c, rows: rows.length } satisfies FormulaInput,
    }),
    readOutput: () => ({
      ok: true,
      output: { as: 'columns', table, columns: { [column]: { type } } },
    }),
  });
}
