import type { DeriveType, Cell, Calendar } from '../types.js';

// ── the shapes a row can declare ─────────────────────────────────────────────

/** Which family an op belongs to. Documentation only: nothing in the library reads it, and the unknown-op refusal lists `OP_NAMES` flat. */
export type OpCategory = 'arithmetic' | 'compare' | 'logic' | 'conditional' | 'number' | 'string' | 'date' | 'cast' | 'reducer';

/**
 * What one argument position may hold.
 *
 * `same` and `ordered` are an AGREEMENT: every position wanting either must
 * settle on ONE type, and `ordered` adds that the type must be one you can put
 * in an order (a boolean has no order, so `lt(a, b)` over booleans is refused
 * rather than quietly reading `false < true`). `unit` and `target` are literal
 * WORDS — a date unit or a cast target written down, never computed, because a
 * column whose unit came from a cell is a column whose meaning changes per row.
 */
export type ArgWant = DeriveType | 'any' | 'same' | 'ordered' | 'unit' | 'target';

/** How the result's type is worked out: a fixed type, the type its `same`/`ordered` arguments agreed on, or the target word `cast` was given. */
export type YieldRule = DeriveType | 'args' | 'target';

/** The per-row step of a STRICT op. Every cell is present and already the kind the row wanted. */
export type Fold = (cells: readonly Cell[], calendar: Calendar | undefined) => Cell;

/** One argument of a non-strict op, not yet evaluated. */
export type Arm = () => Cell;

/**
 * The per-row step of an op that SEES absence — it gets the arguments
 * unevaluated and decides for itself.
 *
 * Its arms are NOT held to `wants`: an arm that was never run cannot be
 * checked, and a value arm wanting `same` agrees with the OTHER arms, which a
 * lazy op must not run. So each lazy fold owns whatever check it depends on —
 * `if`/`case` check their own CONDITION — and a value arm returns whatever the
 * row held, which can be a kind the judge's computed type did not expect on a
 * row whose data did not keep its declaration's word.
 */
export type LazyFold = (arms: readonly Arm[]) => Cell;

/**
 * What one reducer has seen of one group so far.
 *
 * ONE shape for all six, because a reducer's whole state is: how many values it
 * has taken, what they add up to, the best one so far, whether the best was
 * ever compared across kinds, and — for `countDistinct` alone, made only when
 * that op asks for it — which ones it has already met.
 */
export interface Tally {
  /** How many PRESENT values this tally TOOK. `0` is what makes an empty group answerable; a value a reducer skipped is not counted. */
  n: number;
  total: number;
  best: Cell;
  /** `min`/`max` only: a value of another KIND arrived, so the group has no one order and no best. */
  mixed: boolean;
  seen: Set<Cell> | null;
}

/**
 * The fold of a REDUCER — many rows, one answer, broadcast back to every row of
 * the group.
 *
 * Absence never reaches `step`: a row whose value is absent, or is not the kind
 * the position wanted, is SKIPPED. That is not an exception to the absence law
 * but the other side of it — the law is about the arguments of one row, and a
 * reducer's rows are not its arguments. It is also what makes `sum(if(cond, x,
 * null))` the honest SUMIF: the rows the condition did not pick add nothing,
 * rather than adding a zero nobody measured.
 *
 * What an EMPTY tally comes to is pinned per row and stated beside it: `count`
 * and `countDistinct` answer `0` (counting nothing is honestly none), and the other
 * four answer ABSENT (the average of nothing is not zero, and neither is the
 * total of nothing).
 */
export interface Reduce {
  /** A fresh, empty tally for one group. */
  readonly start: () => Tally;
  /** One PRESENT value into it. */
  readonly step: (tally: Tally, cell: Cell) => void;
  /** What the tally comes to. */
  readonly done: (tally: Tally) => Cell;
}

interface OpCommon {
  readonly category: OpCategory;
  /** Fewest arguments. */
  readonly least: number;
  /** Most arguments; `Number.POSITIVE_INFINITY` for a variadic op. */
  readonly most: number;
  /** The arity as a REFUSAL says it, in words. */
  readonly takes: string;
  /** `case` only: the arguments are condition/value pairs plus a fallback, so there must be an odd number of them. */
  readonly odd?: true;
  /** What each position wants. With `repeat: 'last'` the final entry covers every further position; with `'cycle'` the list repeats, and a final odd argument takes the last entry. */
  readonly wants: readonly ArgWant[];
  readonly repeat: 'last' | 'cycle';
  readonly yields: YieldRule;
  /** `always`: the node MUST name a calendar. `when-week`: it must, and only, when the unit is `week`. Absent: naming one is refused. */
  readonly calendar?: 'always' | 'when-week';
  /** The why-sentence fragment, given its arguments already in words. */
  readonly words: (args: readonly string[]) => string;
}

/**
 * One op, in one of three shapes: it folds its arguments for one row
 * (`strict: true`), it SEES their absence for one row (`strict: false`), or it
 * folds many ROWS into one answer (`reduces: true`).
 *
 * `strict` is the absence law made into data ({@link ../walk.ts}); `reduces` is
 * the group law ({@link ../../calculations/derived/groups.ts}). Both are read, never guessed — a walker
 * that inferred which kind an op was would be a second opinion about the table.
 */
export type Op =
  | (OpCommon & { readonly reduces?: undefined; readonly strict: true; readonly of: Fold })
  | (OpCommon & { readonly reduces?: undefined; readonly strict: false; readonly of: LazyFold })
  | (OpCommon & { readonly reduces: true; readonly strict?: undefined; readonly of: Reduce });
