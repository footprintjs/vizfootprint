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
 * source position, and the row count at each position where the clause is in
 * force (`foldGrown`'s marks). Its size: the values, plus one count per
 * position where the clause is in force — never a function of the rows. A table no commit stamps (a source that can be replaced, or a log
 * whose commits name no extent) keeps the distinct values and the one count,
 * and is read whole at every position.
 *
 * ONE SCAN PER REPLY: the values and the row count a reply serves always come
 * from the same scan, cut at the same extent. `foldGrown` rebuilds every
 * count it keeps from the scan its values come from, and `nearAt` cuts the
 * values at the kept extent its count comes from.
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
 * Fold `scan` — every row under the clause below `to` — keeping the count at
 * `to`, at each of `marks` (extents at or below `to`) and at each extent
 * `prev` kept a count for. Every value and every count comes from `scan`: a
 * refresh can change what the clause selects (a derived column dropped or
 * redefined), so nothing from an earlier scan is kept but where it was read.
 * The caller scans at least as far as `prev` did (`growStep`).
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
  const at = new Set([...(prev?.grown?.counts.map(([e]) => e) ?? []), ...marks, to].filter((e) => e <= to));
  const pairs = [...at].sort((a, b) => a - b).map((e) => [e, below(e)] as const);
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
 * or a fold of a table no commit stamps: the whole fold. Otherwise the fold
 * cut at the largest kept extent not above `extent` — the values first seen
 * below it and the count kept there, both from one cut. At an extent no
 * engine-side door has read yet that is an earlier position's answer: the
 * window `./README.md` states, never a mix of two.
 */
export function nearAt(fold: NearFold, extent: number | undefined): NearFold {
  const grown = fold.grown;
  if (extent === undefined || grown === undefined || extent >= grown.scanned) return fold;
  let cut = 0;
  let rows = 0;
  for (const [at, count] of grown.counts) if (at <= extent) [cut, rows] = [at, count];
  let n = 0;
  while (n < grown.firsts.length && grown.firsts[n]! < cut) n++;
  return { values: fold.values.slice(0, n), rows };
}

/** One record's effect on the selection a view holds, as `session.ts` · `rebuildFold` reads it: a landing, a clear that remembers what it cleared, or a quiet one (an undo, a clear that makes room). A clear of several selections is one step per view it cleared. */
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
  stepOf: (rec: CommitRecord) => readonly SelectionStep[],
  tableOf: (view: string) => string,
): Map<string, { readonly extents: Set<number>; unstamped: boolean }> {
  type Held = { readonly active?: string; readonly cleared?: string };
  const states = new Map<string, ReadonlyMap<string, Held>>();
  const out = new Map<string, { readonly extents: Set<number>; unstamped: boolean }>();
  const none: ReadonlyMap<string, Held> = new Map();
  for (const rec of records) {
    let state = (rec.parent === null ? undefined : states.get(rec.parent)) ?? none;
    const steps = stepOf(rec);
    if (steps.length > 0) {
      const after = new Map(state);
      for (const step of steps) {
        const held = after.get(step.view) ?? {};
        // a clear remembers the selection it took away (or keeps what an earlier clear remembered); a quiet one remembers nothing new
        const cleared = step.kind === 'clear' ? (held.active ?? held.cleared) : held.cleared;
        const next: Held = step.kind === 'land' ? { active: rec.id } : cleared === undefined ? {} : { cleared };
        after.set(step.view, next);
      }
      state = after;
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
 * `retravelStale`). Nothing to do when no version moved and the fold already
 * keeps a count at `to`. Otherwise one new scan (`foldGrown`): from zero when
 * there is no grown fold to carry (no record, a refusal, a plain fold — and
 * then only once a version moved, as for any table); else EXTENDED — as far as
 * `to` and at least as far as the fold reached, with a count at `to` and at
 * every extent it kept one for, so a position read before keeps its answer
 * and every count comes from the scan the values do (a refresh may have
 * changed what the clause selects).
 */
export function growStep(
  rec: { readonly near: ReadonlyMap<string, NearFold | { readonly rejected: string }>; readonly at: Readonly<Record<string, string | null>> } | undefined,
  now: Readonly<Record<string, string | null>>,
  to: number,
): GrowStep {
  if (rec === undefined) return { kind: 'refold', to, marks: [] };
  const moved = Object.keys(now).some((t) => rec.at[t] !== now[t]);
  const parts = [...rec.near.values()].map((f) => ('rejected' in f ? undefined : f.grown));
  if (parts.some((g) => g === undefined)) return moved ? { kind: 'refold', to, marks: [] } : { kind: 'skip' };
  const grown = parts as NonNullable<NearFold['grown']>[];
  if (!moved && grown.every((g) => g.scanned >= to && g.counts.some(([e]) => e === to))) return { kind: 'skip' };
  return { kind: 'extend', to: Math.max(to, ...grown.map((g) => g.scanned)), marks: [to] };
}
