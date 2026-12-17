import { type Token, refuse, tokenize, Refusal } from './tokens.js';
import { type FormulaNode, FUNCTIONS, FORMULA_FUNCTIONS, type FormulaFunction, type FormulaParse } from './grammar.js';

// ── the parser ───────────────────────────────────────────────────────────────

/**
 * A precedence parser over the tokens: `+`/`-` bind loosest, then `*`/`/`, then
 * a unary minus, then a primary. Recursive descent, one method per rule, so the
 * grammar in this file's header and the code below are the same six lines.
 */
class Parser {
  private at = 0;
  /** Every column the formula mentions, in first-seen order — the read-set the judge checks. */
  readonly columns: string[] = [];

  constructor(private readonly tokens: readonly Token[]) {}

  private peek(): Token {
    return this.tokens[this.at]!;
  }

  private take(): Token {
    const token = this.tokens[this.at]!;
    this.at += 1;
    return token;
  }

  private note(name: string): void {
    if (!this.columns.includes(name)) this.columns.push(name);
  }

  parse(): FormulaNode {
    const node = this.expression();
    const rest = this.peek();
    if (rest.kind !== 'end') refuse(`"${rest.text}" at position ${String(rest.at)} is not part of the formula`);
    return node;
  }

  private expression(): FormulaNode {
    let left = this.term();
    for (let token = this.peek(); token.kind === 'op' && (token.text === '+' || token.text === '-'); token = this.peek()) {
      this.take();
      left = { kind: 'binary', op: token.text, left, right: this.term() };
    }
    return left;
  }

  private term(): FormulaNode {
    let left = this.unary();
    for (let token = this.peek(); token.kind === 'op' && (token.text === '*' || token.text === '/'); token = this.peek()) {
      this.take();
      left = { kind: 'binary', op: token.text, left, right: this.unary() };
    }
    return left;
  }

  private unary(): FormulaNode {
    const token = this.peek();
    if (token.kind === 'op' && token.text === '-') {
      this.take();
      return { kind: 'negate', of: this.unary() };
    }
    return this.primary();
  }

  private primary(): FormulaNode {
    const token = this.take();
    if (token.kind === 'number') return { kind: 'number', value: token.value as number };
    if (token.kind === 'column') {
      const name = token.value as string;
      this.note(name);
      return { kind: 'column', name };
    }
    if (token.kind === '(') {
      const inner = this.expression();
      if (this.take().kind !== ')') refuse(`the "(" at position ${String(token.at)} is never closed`);
      return inner;
    }
    if (token.kind === 'name') {
      const name = token.value as string;
      const fn = FUNCTIONS.get(name);
      if (this.peek().kind === '(') {
        if (fn === undefined) {
          refuse(`there is no function named "${name}" at position ${String(token.at)} — the formula knows ${FORMULA_FUNCTIONS.join(', ')}`);
        }
        return this.call(name, fn, token.at);
      }
      // A bare name that IS a function is a function somebody forgot to call.
      // Saying so is more use than reading it as a column nobody has.
      if (fn !== undefined) refuse(`"${name}" at position ${String(token.at)} is a function and needs its arguments in ( )`);
      this.note(name);
      return { kind: 'column', name };
    }
    refuse(
      token.kind === 'end'
        ? `the formula stops at position ${String(token.at)} — something is missing at the end`
        : `"${token.text}" at position ${String(token.at)} is not where a value can go`,
    );
  }

  private call(name: string, fn: FormulaFunction, at: number): FormulaNode {
    this.take(); // the '('
    const args: FormulaNode[] = [this.expression()];
    for (let token = this.peek(); token.kind === ','; token = this.peek()) {
      this.take();
      args.push(this.expression());
    }
    if (this.take().kind !== ')') refuse(`the arguments of "${name}" at position ${String(at)} are never closed`);
    if (args.length < fn.least || args.length > fn.most) {
      refuse(`"${name}" at position ${String(at)} takes ${fn.takes}, and it was given ${String(args.length)}`);
    }
    return { kind: 'call', name, args };
  }
}

/**
 * Read a formula. Total over any string: it answers with the tree and the
 * columns the tree reads, or with the ONE sentence saying what is wrong and
 * where — never a throw, and never a half-parsed tree.
 *
 * ```ts
 * parseFormula('cases / 1000');
 * // { ok: true, node: {…}, columns: ['cases'] }
 * parseFormula('cases % 2');
 * // { ok: false, problem: 'the formula has no rule for "%" at position 7' }
 * ```
 */
export function parseFormula(expression: string): FormulaParse {
  if (expression.trim().length === 0) {
    return { ok: false, problem: "the formula is empty — write an expression over this table's number columns" };
  }
  try {
    const parser = new Parser(tokenize(expression));
    const node = parser.parse();
    return { ok: true, node, columns: [...parser.columns] };
  } catch (error) {
    /* v8 ignore next 2 -- `Refusal` is this module's only throw; the rethrow exists so a genuine bug never reads as a formula problem */
    if (!(error instanceof Refusal)) throw error;
    return { ok: false, problem: error.message };
  }
}
