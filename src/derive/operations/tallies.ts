import type { Tally, Reduce } from './contract.js';
import type { Cell } from '../types.js';
import { isBefore } from './values.js';

// ── the six reducers, as tallies ─────────────────────────────────────────────
const tally = (): Tally => ({ n: 0, total: 0, best: null, mixed: false, seen: null });

/**
 * A value into a `min`/`max` tally, or the mark that the group cannot be
 * ordered.
 *
 * WHY: the row walk makes a row's `ordered` arguments one kind
 * ({@link ../walk.ts}, `cellsFor`), and a group is held to the same law — a
 * group holding `"N/A"` and `5` has no smallest, and letting one win would
 * make the answer depend on which arrived first.
 */
function orderedStep(t: Tally, cell: Cell, better: (candidate: Cell, best: Cell) => boolean): void {
  if (t.n > 0 && typeof cell !== typeof t.best) {
    t.mixed = true;
    return;
  }
  if (t.n === 0 || better(cell, t.best)) t.best = cell;
  t.n += 1;
}

/** PINNED: counting nothing is honestly NONE — this and `different` are the two reducers whose empty answer is `0`. */
export const counting: Reduce = { start: tally, step: (t) => void (t.n += 1), done: (t) => t.n };

/** PINNED: the total of nothing is ABSENT, never `0` — a silence is not a zero, and a SUMIF that picked no row must say so. */
export const summing: Reduce = {
  start: tally,
  step: (t, cell) => {
    t.n += 1;
    t.total += cell as number;
  },
  done: (t) => (t.n === 0 ? null : t.total),
};

/** PINNED: the average of nothing is absent. Its step is `summing`'s, spelled once — a mean that counted differently from its own sum would be two answers. */
export const averaging: Reduce = { start: tally, step: summing.step, done: (t) => (t.n === 0 ? null : t.total / t.n) };

/** PINNED: the smallest of nothing is absent, and so is the smallest of a group that held two kinds. */
export const smallest: Reduce = { start: tally, step: (t, cell) => orderedStep(t, cell, isBefore), done: (t) => (t.mixed ? null : t.best) };

export const largest: Reduce = { start: tally, step: (t, cell) => orderedStep(t, cell, (candidate, best) => isBefore(best, candidate)), done: (t) => (t.mixed ? null : t.best) };

/** PINNED: counts the DIFFERENT values, by value — a `Set` of primitives is exactly that, the same code-unit equality `eq` keeps. Its set is made only when a value arrives. */
export const different: Reduce = {
  start: tally,
  step: (t, cell) => {
    t.n += 1;
    (t.seen ??= new Set<Cell>()).add(cell);
  },
  done: (t) => (t.seen === null ? 0 : t.seen.size),
};
