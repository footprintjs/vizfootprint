import { type FormulaNode, FUNCTIONS, FormulaError, FORMULA_FUNCTIONS } from '../../analysis/formula/grammar.js';
import type { DataRow } from '../statistics/index.js';
import { cellOf } from '../../data/rowRecord.js';
import type { ColumnInfo } from '../../data/types.js';

// ── the walker ───────────────────────────────────────────────────────────────

/** A cell as a number, or `null` when it is not one — text, a date, a boolean, an absence. */
function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** A number, or the silence it really is. The whole of the arithmetic-edge law. */
function finite(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

/** Where one cell's value comes from. The walker's only way of reaching data — a row, or a column and an index. */
export type CellReader = (column: string) => unknown;

/**
 * One walk of the tree. `null` is the answer whenever an answer would not be a
 * finite number, and it spreads: a `null` anywhere under a node makes that node
 * `null` too. That single rule is what makes a division by zero, an empty cell
 * and `log(0)` all read the same way — as a silence, which is what they are.
 *
 * The reader is a parameter and not a row, so there is ONE walker: the row door
 * below and the columnar walk the chart runs are the same code seen from two
 * sides, and neither can drift into a second opinion about what a formula means.
 */
export function evaluateWith(node: FormulaNode, read: CellReader): number | null {
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'column':
      return asNumber(read(node.name));
    case 'negate': {
      const of = evaluateWith(node.of, read);
      return of === null ? null : finite(-of);
    }
    case 'binary': {
      const left = evaluateWith(node.left, read);
      if (left === null) return null;
      const right = evaluateWith(node.right, read);
      if (right === null) return null;
      return finite(node.op === '+' ? left + right : node.op === '-' ? left - right : node.op === '*' ? left * right : left / right);
    }
    case 'call': {
      const args: number[] = [];
      for (const arg of node.args) {
        const value = evaluateWith(arg, read);
        if (value === null) return null;
        args.push(value);
      }
      // the parser only makes calls the table has; a tree built by hand may name anything, and is told so
      const fn = FUNCTIONS.get(node.name);
      if (fn === undefined) throw new FormulaError(`there is no function named "${node.name}" — the formula knows ${FORMULA_FUNCTIONS.join(', ')}`);
      return finite(fn.of(args));
    }
  }
}

/** One ROW through the tree — the door a caller holding rows wants. */
export function evaluateFormula(node: FormulaNode, row: DataRow): number | null {
  return evaluateWith(node, (name) => cellOf(row, name));
}

// ── the judge ────────────────────────────────────────────────────────────────

/**
 * Judge a parsed formula against the table it will read: every column it
 * mentions must BE a column of that table, and must be one the engine calls a
 * number. Sentences, one per problem, and never a throw.
 *
 * The type rule is the engine's own — `ColumnInfo.type` is what `describeTable`
 * and the memory provider both settle on — so a column this refuses is a column
 * the dashboard also calls text.
 */
export function formulaColumnProblems(
  expression: string,
  referenced: readonly string[],
  table: string,
  columns: readonly ColumnInfo[],
): string[] {
  const problems: string[] = [];
  const types = new Map(columns.map((c) => [c.name, c.type] as const));
  const numbers = columns.filter((c) => c.type === 'number').map((c) => c.name);
  const knows = numbers.length === 0 ? 'this table has no number columns' : `the numbers it may read are ${numbers.join(', ')}`;
  for (const name of referenced) {
    const type = types.get(name);
    if (type === undefined) {
      problems.push(`the formula "${expression}" reads "${name}", which table "${table}" does not have — ${knows}`);
    } else if (type !== 'number') {
      problems.push(`the formula "${expression}" reads "${name}", which table "${table}" holds as ${type} — a formula reads numbers`);
    }
  }
  return problems;
}
