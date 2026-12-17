// ── the functions, and nothing else ──────────────────────────────────────────

/**
 * What each function is called, how many arguments it takes (in numbers for the
 * check and in WORDS for the refusal, so neither has to be derived from the
 * other), and what it does.
 *
 * Five, closed: a name that is not here is refused at parse. `log` is the
 * natural logarithm — and, by the silence rule above, `log(0)` and `log(-1)`
 * are `null` rather than `-Infinity` and `NaN`.
 */
export interface FormulaFunction {
  readonly least: number;
  readonly most: number;
  /** How many arguments it takes, as a refusal says it. */
  readonly takes: string;
  readonly of: (args: readonly number[]) => number;
}

/**
 * The function table, a `Map` so a name is a function only when the table HAS
 * it: `toString(v)` is no function of the formula language, and a bare
 * `constructor` is a column, never a member an object inherits.
 */
export const FUNCTIONS: ReadonlyMap<string, FormulaFunction> = new Map<string, FormulaFunction>([
  ['abs', { least: 1, most: 1, takes: 'one argument', of: (a) => Math.abs(a[0]!) }],
  ['log', { least: 1, most: 1, takes: 'one argument', of: (a) => Math.log(a[0]!) }],
  ['max', { least: 2, most: Number.POSITIVE_INFINITY, takes: 'two or more arguments', of: (a) => Math.max(...a) }],
  ['min', { least: 2, most: Number.POSITIVE_INFINITY, takes: 'two or more arguments', of: (a) => Math.min(...a) }],
  ['round', { least: 1, most: 1, takes: 'one argument', of: (a) => Math.round(a[0]!) }],
]);

/** The function names a formula may call, in the order a refusal lists them. */
export const FORMULA_FUNCTIONS: readonly string[] = Object.freeze([...FUNCTIONS.keys()]);

// ── the tree ─────────────────────────────────────────────────────────────────

/** One node of a parsed formula. Inert data: a walker reads it, nothing executes it. */
export type FormulaNode =
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'column'; readonly name: string }
  | { readonly kind: 'negate'; readonly of: FormulaNode }
  | { readonly kind: 'binary'; readonly op: '+' | '-' | '*' | '/'; readonly left: FormulaNode; readonly right: FormulaNode }
  | { readonly kind: 'call'; readonly name: string; readonly args: readonly FormulaNode[] };

/** A parsed formula, or the one sentence saying why it is not one. */
export type FormulaParse =
  | { readonly ok: true; readonly node: FormulaNode; readonly columns: readonly string[] }
  | { readonly ok: false; readonly problem: string };

/** Thrown by {@link formulaAnalysis} when it is handed an expression that does not parse. */
export class FormulaError extends Error {
  readonly problem: string;
  constructor(problem: string) {
    super(`invalid formula: ${problem}`);
    this.name = 'FormulaError';
    this.problem = problem;
  }
}
