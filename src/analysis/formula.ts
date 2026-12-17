/**
 * THE FORMULA — a derived column a person can write, as data.
 *
 * Everything else in this folder is an analysis a DEVELOPER wrote: a flowchart,
 * a fit, a statistic. A formula is the one analysis whose whole content is a
 * sentence somebody typed — `cases / population * 1000` — and that is exactly
 * why it needs its own evaluator rather than the language's. `eval`, `new
 * Function` and a prototype walk are all ways of running a person's text as a
 * PROGRAM, and the text on this door is not a program: it is an arithmetic
 * expression over the columns of one table, and nothing in this file can
 * express anything else.
 *
 * So the grammar is written out by hand and it is the whole of what may be
 * said:
 *
 *     expression := term (('+' | '-') term)*
 *     term       := unary (('*' | '/') unary)*
 *     unary      := '-' unary | primary
 *     primary    := number | column | call | '(' expression ')'
 *     call       := function '(' expression (',' expression)* ')'
 *     column     := identifier | '"' any name '"'
 *
 * A tokenizer, a precedence parser to an AST, and a walker over one row. No
 * strings, no comparisons, no assignment, no property access, no calls but the
 * five named below. **Anything outside the grammar is refused at PARSE, in a
 * sentence naming the token and where it sits** — never at run, over a row,
 * once half a column has already been computed.
 *
 * ## A silence stays a silence
 *
 * One rule covers every arithmetic edge, and it is the rule the rest of this
 * library already keeps: an absence is not a number and must not become one.
 * **A step that cannot produce a finite number produces `null`, and `null`
 * spreads through everything above it.** So a division by zero is `null`, never
 * `Infinity`; a row whose column is empty, or text, or a date, is `null` for
 * that row, never `0`; `log(0)` is `null`, never `-Infinity`. A column of
 * silences reads as a column of silences.
 */

export { FORMULA_FUNCTIONS, FormulaError } from './formula/grammar.js';
export type { FormulaNode, FormulaParse } from './formula/grammar.js';
export { parseFormula } from './formula/parser.js';
export { evaluateWith, evaluateFormula, formulaColumnProblems } from './formula/evaluate.js';
export type { CellReader } from './formula/evaluate.js';
export { formulaAnalysis } from './formula/analysis.js';
export type { FormulaColumnType, FormulaOptions } from './formula/analysis.js';
