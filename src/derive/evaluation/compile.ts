import type { CellReader, Cell, Calendar, Expr } from '../types.js';
import { type GroupAnswer, holderOf, asCell } from './guards.js';
import { type Op, wantAt, type Arm, opOf } from '../ops.js';

// ── the walk: planned once per tree ──────────────────────────────────────────

/**
 * A tree compiled: what one row comes to, read through the reader, with the
 * group answering the reducer nodes. The same signature {@link evaluate} has
 * after its first argument — a compiled tree IS the walk with the tree already
 * decided.
 */
export type Compiled = (read: CellReader, group?: GroupAnswer) => Cell;

/**
 * Names a compiled closure after the op or leaf it came from — nothing a row
 * pays for, since it runs once at PLAN time, not per row.
 *
 * Every op fold in `../ops.ts` is written as an object-literal arrow, so its own
 * `.name` is `"of"` regardless of which op it is (`{ div: { of: (c) => ... }
 * }` infers the PROPERTY's name, `of`, not the op's) — and every node this
 * file compiles to is itself an anonymous arrow, so an uncaught throw from a
 * fold walked a stack of `<anonymous>` frames a person at 2am could not point
 * at a node in the tree. This is the cheap half of the fix: a stack trace
 * names the op. (It is not the whole fix — see "Judge first" above: every op
 * in the table is written to be TOTAL over a judged tree and never throws, so
 * this is for the day that law has a bug in it, not the ordinary row.)
 */
function named(fn: Compiled, name: string): Compiled {
  Object.defineProperty(fn, 'name', { value: name, configurable: true });
  return fn;
}

/**
 * A STRICT node, compiled: each argument's want and whether it must agree with
 * its siblings are decided here, once; the row pays the arguments and the fold.
 *
 * The cells array is ONE per node, refilled per row, because a strict fold
 * reads it and returns a cell — none keeps it (`../ops.ts` is a closed table),
 * so a fresh array per row would be an allocation for nobody.
 */
function compileStrict(name: string, op: Op & { readonly strict: true }, args: readonly Compiled[], calendar: Calendar | undefined): Compiled {
  const count = args.length;
  const wants = args.map((_, at) => wantAt(op, at, count));
  const holds = wants.map(holderOf);
  // The judge made the DECLARED types agree; this makes the values agree, for the row where the data did not keep the declaration's word.
  const agrees = wants.map((want) => want === 'same' || want === 'ordered');
  const cells: Cell[] = args.map(() => null);
  const fold = op.of;
  return named((read, group) => {
    let shared: string | null = null;
    for (let at = 0; at < count; at += 1) {
      const cell = args[at]!(read, group);
      if (cell === null || !holds[at]!(cell)) return null;
      if (agrees[at]) {
        if (shared === null) shared = typeof cell;
        else if (shared !== typeof cell) return null;
      }
      cells[at] = cell;
    }
    return asCell(fold(cells, calendar));
  }, name);
}

/**
 * A LAZY node, compiled — one of the four that see absence. Its arms are
 * UNEVALUATED thunks by law (`case` must not run the arm it did not pick;
 * `coalesce` must stop at the first value there is), and they are built ONCE:
 * each thunk reads the row from a slot this closure sets before the fold runs,
 * so a row costs no closures. A tree is a tree — no node is its own arm — and
 * a reader is a reader (`CellReader` answers a cell, it does not walk), so the
 * slot is never overwritten while a fold is reading it.
 *
 * WHY no holderOf here: the arms are unevaluated, and a `same` position agrees
 * with the OTHER arms — the ones a lazy op must not run. See "Judge first"
 * above for the limit this leaves.
 */
function compileLazy(name: string, op: Op & { readonly strict: false }, args: readonly Compiled[]): Compiled {
  // Definitely assigned before any arm can run: the closure below sets both before it calls the fold.
  let read!: CellReader;
  let group: GroupAnswer | undefined;
  const arms: Arm[] = args.map((arg) => () => arg(read, group));
  const fold = op.of;
  return named((atRead, atGroup) => {
    read = atRead;
    group = atGroup;
    return asCell(fold(arms));
  }, name);
}

/**
 * One tree into one closure tree, ONCE — the plan the walker makes per tree
 * rather than per row.
 *
 * Everything that is a property of the TREE is decided here: the op behind
 * each name, what each strict position wants, which positions must agree, the
 * thunks a lazy op hands its fold. What is left for the row is the reads and
 * the ops themselves ({@link compileStrict}, {@link compileLazy}). A reducer
 * node reads no row: it asks the group, by its own node, and is absent under
 * no group — the same silence {@link evaluate} always kept.
 *
 * COMPILING ASSUMES A JUDGED TREE. The judge (`../judge.ts` ·
 * `judgeDerivedColumn`) is untouched by this and is not re-run here: an op
 * name the grammar does not know is a tree the judge never accepted, and this
 * throws on it the way the walk always did (`opOf(...)!`), when the tree is
 * planned rather than at its first row.
 *
 * ```ts
 * const rate = compile({ op: 'div', args: [{ col: 'cases' }, { col: 'population' }] });
 * for (const row of rows) out.push(rate((c) => row[c]));
 * ```
 */
export function compile(expr: Expr): Compiled {
  if (expr.col !== undefined) {
    const column = expr.col;
    return named((read) => asCell(read(column)), `col:${column}`);
  }
  if (expr.lit !== undefined) {
    const literal = expr.lit;
    return named(() => literal, 'lit');
  }
  const op = opOf(expr.op)!;
  if (op.reduces === true) return named((_read, group) => (group === undefined ? null : asCell(group(expr))), `reduce:${expr.op}`);
  const args = expr.args.map(compile);
  return op.strict ? compileStrict(expr.op, op, args, expr.calendar) : compileLazy(expr.op, op, args);
}

/**
 * The closure tree of a tree, remembered BY THE TREE — so the two one-row
 * doors below pay the plan once and a lookup per row, never a plan per row.
 *
 * Keyed by identity, which is safe because a tree is declared data with
 * `readonly` in every position: nothing in this grammar edits a tree after it
 * is declared, and a caller holding a tree the judge accepted holds the very
 * object this remembers. The hot loops (`../../calculations/derived/groups.ts`) do not come through
 * here — they compile once before the loop and hold the closure themselves.
 */
const planned = new WeakMap<Expr, Compiled>();

export function plannedOf(expr: Expr): Compiled {
  let compiled = planned.get(expr);
  if (compiled === undefined) {
    compiled = compile(expr);
    planned.set(expr, compiled);
  }
  return compiled;
}

/**
 * One row through the tree, reached only through the reader.
 *
 * ```ts
 * evaluate({ op: 'div', args: [{ col: 'cases' }, { col: 'population' }] }, (c) => row[c]);
 * ```
 *
 * A thin door over {@link compile}: the tree is planned once and remembered,
 * so every answer this ever gave is now a compiled answer — the tests behind
 * it are the proof the two agree. A REDUCER node does not read this row — it
 * reads the group this row is in, and `group` is where that answer comes from
 * ({@link ../../calculations/derived/groups.ts}). Without one a reducer is absent: a tree that asks what
 * a group came to, walked with no group under it, has no answer, and inventing
 * one would be inventing a number. The judge refuses that declaration long
 * before this, so the silence here is the door being total rather than a path
 * a column can take.
 */
export function evaluate(expr: Expr, read: CellReader, group?: GroupAnswer): Cell {
  return plannedOf(expr)(read, group);
}
