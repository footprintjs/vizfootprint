/**
 * WHAT THE ENGINE SAID ABOUT ONE CLAUSE'S ROWS, AND HOW A POSITION READS IT.
 *
 * A clause that travels a relation is folded by the source's engine
 * (`session.ts` · `nearValues`): the distinct near-column values of the rows
 * under it, and how many rows there were.
 *
 * THE LAW: a travel at a position is folded over the rows THAT POSITION names
 * — its commit's extent behind the head, every landed row at the head — the
 * same rows every other read there is answered over. So a row that arrives
 * after a selection landed travels for it from the first position whose
 * extent holds it, and a position before the arrival never gains it.
 *
 * On a table whose commits are stamped with an extent (a `growing` source,
 * `../log/log.ts` · `CommitRecord.extents`) the source only appends — it
 * refuses a removal or a rewrite — so the set under a clause only grows with
 * the extent, and a fold keeps no row: per distinct near value its FIRST
 * source position (`nearAt(extent)` = the values first seen below it), and the
 * row count at each extent it was folded at (`foldGrown`'s marks: the stamps
 * of the positions where the clause is in force). Its size is the number of
 * distinct near values plus one count per extent it was read at — never a
 * function of the rows. A table no commit stamps (a source that can be
 * replaced, or an older log) keeps the distinct values and the one count, as
 * before, and is read whole at every position.
 */
import type { CommitRecord } from '../log/index.js';

export interface NearFold {
  /** The distinct near values of the rows under the clause (`null`/`undefined` dropped: a null key joins nothing), in source order. */
  readonly values: readonly unknown[];
  /** How many rows were under the clause — the engine's own count; on a stamped table, the count at `grown.scanned`. */
  readonly rows: number;
  /** On a stamped table only: how far the fold reaches, each value's first position (parallel to `values`, ascending), and the count at each extent it was folded at (ascending). */
  readonly grown?: {
    readonly scanned: number;
    readonly firsts: readonly number[];
    readonly counts: readonly (readonly [extent: number, rows: number])[];
  };
}

/** The rows an engine handed back for a clause, below one extent: each row's source position and its near value. Read once, never kept. */
export interface NearScan {
  readonly at: readonly number[];
  readonly values: readonly unknown[];
}

/**
 * Fold `scan` — every row under the clause below `to` — into `prev`, and keep
 * the count at `to` and at each of `marks` (extents at or below `to`). The
 * first positions come from whichever of the two reaches further; the counts
 * already kept stay (the source only appends, so a count below an extent
 * never changes).
 */
export function foldGrown(prev: NearFold | undefined, scan: NearScan, to: number, marks: readonly number[]): NearFold {
  const order = scan.at.map((_, i) => i).sort((a, b) => scan.at[a]! - scan.at[b]!); // an engine may answer in any order
  const sorted = order.map((i) => scan.at[i]!);
  const below = (extent: number): number => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]! < extent) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const counts = new Map<number, number>(prev?.grown?.counts);
  for (const m of [...marks, to]) if (m <= to && !counts.has(m)) counts.set(m, below(m));
  const pairs = [...counts].sort((a, b) => a[0] - b[0]);
  if (prev?.grown !== undefined && prev.grown.scanned >= to) {
    return { values: prev.values, rows: prev.rows, grown: { ...prev.grown, counts: pairs } };
  }
  const firsts = new Map<unknown, number>();
  for (const i of order) {
    const v = scan.values[i];
    if (v !== null && v !== undefined && scan.at[i]! < to && !firsts.has(v)) firsts.set(v, scan.at[i]!);
  }
  return { values: [...firsts.keys()], rows: below(to), grown: { scanned: to, firsts: [...firsts.values()], counts: pairs } };
}

/**
 * The fold as a position naming `extent` reads it. No extent (the head, or a
 * commit stamped with none), an extent at or past how far the fold reaches,
 * or a fold of a table no commit stamps: the whole fold. Otherwise the values
 * first seen below `extent`, and the count kept there — or, at an extent the
 * fold was never folded at (a position no engine-side door has read yet: the
 * window `./README.md` states), the count at the nearest extent below it.
 */
export function nearAt(fold: NearFold, extent: number | undefined): NearFold {
  const grown = fold.grown;
  if (extent === undefined || grown === undefined || extent >= grown.scanned) return fold;
  let n = 0;
  while (n < grown.firsts.length && grown.firsts[n]! < extent) n++;
  let rows = 0;
  for (const [at, count] of grown.counts) if (at <= extent) rows = count;
  return { values: fold.values.slice(0, n), rows };
}

/** One record's effect on the selection a view holds, as `session.ts` · `rebuildFold` reads it: a landing, a clear that remembers what it cleared, or a quiet one (an undo, a clear that makes room). */
export type SelectionStep = { readonly view: string; readonly kind: 'land' | 'clear' | 'quiet' };

/**
 * WHERE EACH LANDING IS IN FORCE, in one forward pass over the log: for every
 * landing, the extent stamped on each record at which it is the view's live
 * selection or the one its clear remembers (`clearedFilters`' rule), and
 * whether any such record is stamped with none. A replay folds each landing
 * up to the last of these and keeps a count at each, exactly as far as a
 * position will read it — a landing a later one replaced is not folded past
 * the position that replaced it.
 */
export function extentsInForce(
  records: readonly CommitRecord[],
  stepOf: (rec: CommitRecord) => SelectionStep | undefined,
  tableOf: (view: string) => string,
): Map<string, { readonly extents: Set<number>; unstamped: boolean }> {
  type Held = { readonly active?: string; readonly cleared?: string };
  const states = new Map<string, ReadonlyMap<string, Held>>();
  const out = new Map<string, { readonly extents: Set<number>; unstamped: boolean }>();
  const none: ReadonlyMap<string, Held> = new Map();
  for (const rec of records) {
    let state = (rec.parent === null ? undefined : states.get(rec.parent)) ?? none;
    const step = stepOf(rec);
    if (step !== undefined) {
      const held = state.get(step.view) ?? {};
      // a clear remembers the selection it took away (or keeps what an earlier clear remembered); a quiet one remembers nothing new
      const cleared = step.kind === 'clear' ? (held.active ?? held.cleared) : held.cleared;
      const next: Held = step.kind === 'land' ? { active: rec.id } : cleared === undefined ? {} : { cleared };
      state = new Map(state).set(step.view, next);
    }
    states.set(rec.id, state);
    for (const [view, held] of state) {
      const extent = rec.extents?.[tableOf(view)];
      for (const id of [held.active, held.cleared]) {
        if (id === undefined) continue;
        const entry = out.get(id) ?? { extents: new Set<number>(), unstamped: false };
        out.set(id, entry);
        if (extent === undefined) entry.unstamped = true;
        else entry.extents.add(extent);
      }
    }
  }
  return out;
}

/** What a door does with one live landing's record on a stamped table, to answer at a position naming `to` rows. */
export type GrowStep = { readonly kind: 'skip' } | { readonly kind: 'extend' | 'refold'; readonly to: number; readonly marks: readonly number[] };

/**
 * THE DOOR'S DECISION for a live landing on a stamped table (`session.ts` ·
 * `retravelStale`). A stamped source only appends, so a fold is EXTENDED to
 * the rows the position names; it is folded again from zero only when there
 * is nothing to extend (no record, a refusal, a plain fold — and then only
 * once the rows moved, as for any table) or another table's rows moved — and
 * then it still reaches as far, and keeps a count where, the fold it replaces
 * did, so a position read before keeps its answer.
 */
export function growStep(
  rec: { readonly near: ReadonlyMap<string, NearFold | { readonly rejected: string }>; readonly at: Readonly<Record<string, string | null>> } | undefined,
  now: Readonly<Record<string, string | null>>,
  table: string,
  to: number,
): GrowStep {
  if (rec === undefined) return { kind: 'refold', to, marks: [] };
  const moved = Object.keys(now).filter((t) => rec.at[t] !== now[t]);
  const parts = [...rec.near.values()].map((f) => ('rejected' in f ? undefined : f.grown));
  if (parts.some((g) => g === undefined)) return moved.length === 0 ? { kind: 'skip' } : { kind: 'refold', to, marks: [] };
  const grown = parts as NonNullable<NearFold['grown']>[];
  if (moved.some((t) => t !== table)) {
    return { kind: 'refold', to: Math.max(to, ...grown.map((g) => g.scanned)), marks: grown.flatMap((g) => g.counts.map(([e]) => e)) };
  }
  if (grown.every((g) => g.scanned >= to && g.counts.some(([e]) => e === to))) return { kind: 'skip' };
  return { kind: 'extend', to, marks: [] };
}
