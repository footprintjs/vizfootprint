import type { Row } from './columns.js';

// ── evaluate() surface: "rows or count surface" (D24 build step 1). ───────

export interface EvaluateOptions {
  /** Default `'rows'`. `'count'` skips materializing row objects — the cheap surface for gap/threshold checks. */
  readonly mode?: 'rows' | 'count';
  /** Optional column projection. Ignored in `'count'` mode. Absent = all columns. */
  readonly columns?: readonly string[];
  /** Optional row cap (rows mode only). A provider MAY still return fewer per `capabilities.maxRows`. */
  readonly limit?: number;
  /**
   * The sheet's window (rows mode only): the order the rows come back in, and
   * how many matching rows to skip before the first one returned. A provider
   * without `capabilities.canSort` rejects a `sort` with `unsupported-sort` —
   * never a silent source order. `offset` past the last match answers zero
   * rows with the honest `count`; a negative or fractional offset is rejected.
   */
  readonly sort?: readonly SortSpec[];
  readonly offset?: number;
  /** Rows mode only: also return each returned row's index in the table's source order (`EvaluateResult.indices`) — what a positional row identity is made of. */
  readonly indices?: boolean;
  /**
   * THE EXTENT: judge only the first `extent` rows **in the table's SOURCE
   * ORDER**, in both modes. This is what a number over a `growing` source is
   * read with behind the cursor — the prefix that existed when the commit
   * landed (`../source/types.ts` · SOURCE_ARRIVALS).
   *
   * WHY IT IS NOT `limit`. `limit` and `offset` are a WINDOW over the rows that
   * MATCHED, and they are rows-mode only; an extent is a bound on WHICH ROWS
   * ARE JUDGED AT ALL, and the count it produces is the honest one. Asking for
   * "the first 1,000 matches" and "the matches among the first 1,000 rows" are
   * two different questions, and a source that grows makes only the second one
   * reproducible.
   *
   * WHY SOURCE ORDER SURVIVES A `sort`: the bound is on the row's own position,
   * so a sorted read over an extent answers the same SET of rows in a different
   * order — which is the only reading that agrees with the unsorted count.
   *
   * A negative or fractional extent is `bad-window`, in the same sentence
   * `offset` and `limit` are refused in. An engine that cannot honour it
   * refuses `not-implemented` rather than answering over every row it holds
   * (`wasmProvider.ts`), which is why a `growing` source is a memory-engine
   * table at the def door.
   */
  readonly extent?: number;
}

/** One sort key: a column, a direction, and where absent values (null, undefined, NaN) go — last unless said otherwise. */
export interface SortSpec {
  readonly field: string;
  readonly dir: 'asc' | 'desc';
  readonly absent?: 'first' | 'last';
}

export interface EvaluateResult {
  /**
   * The RESOLVED predicate SQL text for this call — a DESCRIPTOR (mirrors
   * `CommitRecord.predicateSQL`'s documented role, `src/log/log.ts:68-69`:
   * "a descriptor for verification / replay determinism"), not proof that
   * SQL was executed. `capabilities.canEvaluateSQL` says whether an engine
   * actually ran it. This is the field the D24 invariant test pins: the SAME
   * clause resolves to the SAME `sql` regardless of engine or internal
   * storage layout.
   */
  readonly sql: string;
  /** Row count matching the predicate. Always present, even in `'rows'` mode. */
  readonly count: number;
  /** Present unless `mode: 'count'`. */
  readonly rows?: readonly Row[];
  /** Rows mode with an `offset`: the offset honoured (clamped to `count`), so a window knows where it starts. */
  readonly start?: number;
  /** Rows mode with `indices: true`: the source-order index of each returned row, parallel to `rows`. */
  readonly indices?: readonly number[];
}

// ── find(): "where is the next match in THIS order?" (the sheet's Ctrl+F). ─

/**
 * ONE new question on the port, and the reason it is on the port at all: only
 * the engine can answer "the POSITION of the next match in this order" without
 * walking the table. A consumer that filtered instead would answer a different
 * question — filtering REMOVES rows, and a find must leave the view exactly as
 * it is and only say where to stand (src/data/README.md, "A find is a read").
 *
 * A FIND IS A TEXT QUESTION: the match is a case-insensitive SUBSTRING over the
 * TEXT FORM of a cell (`cellString` in the memory engine, `CAST(… AS VARCHAR)`
 * in SQL). The two engines agree on strings and integers; floats, timestamps and
 * one class of case fold (the ones that CHANGE LENGTH, `İ` → `i` + a combining
 * dot) are the known divergences — named in the README and pinned by a test
 * rather than papered over.
 */
export interface FindOptions {
  /** What a person typed. Empty after trimming is `bad-find` — a search for nothing is not a search. */
  readonly text: string;
  /** Which columns to look in. Empty is `bad-find`: the CALLER decides the default (the session uses the text columns of the projection). */
  readonly columns: readonly string[];
  /** The order the positions are counted in — the same `sort` the window was read with, or absent for source order. */
  readonly sort?: readonly SortSpec[];
  /** The view position to search FROM, inclusive. Negative or fractional is `bad-find`. */
  readonly from: number;
  /** `'forward'` = the first match at a position ≥ `from`; `'backward'` = the last match at a position ≤ `from`. Anything else is `bad-find`. */
  readonly direction: 'forward' | 'backward';
}

/**
 * The ONE judgement of a malformed find, in the ONE set of words both engines
 * refuse in — `undefined` when the ask is well formed.
 *
 * WHY it lives beside the type and not inside an engine: `bad-find` is a fact
 * about the ASK, not about a backend, so two engines must not be able to
 * disagree about which asks are askable or say it two ways. The memory engine
 * calls it directly; the SQL builder (`findSQL`) calls it and throws the
 * sentence as a `WindowRefusal` its provider converts.
 *
 * `direction` is judged at RUNTIME even though the type pins it: this port is
 * reached across an HTTP door (the session's `findInView` is served as JSON),
 * and a word the compiler never saw must be refused rather than silently read
 * as "backward".
 */
export function badFindReason(options: FindOptions): string | undefined {
  if (options.text.trim() === '') return 'a find needs something to look for — the text was empty';
  // WHY the whole-number sentence is word for word `bad-window`'s: it is the same
  // complaint about the same kind of number, and one library says it one way.
  if (!Number.isInteger(options.from) || options.from < 0) return `from must be a whole number at or above zero (got ${String(options.from)})`;
  if (options.direction !== 'forward' && options.direction !== 'backward') return `direction must be "forward" or "backward" (got ${JSON.stringify(options.direction)})`;
  if (options.columns.length === 0) return 'a find needs at least one column to look in';
  return undefined;
}

/**
 * Where the next match is — and how many there are in the whole view, so a
 * reader knows what they are walking.
 *
 * TWO SHAPES, and the type is what keeps them apart: a MISS (`position: null`)
 * carries no ordinal, no index and no row, because there is nothing to name;
 * a HIT carries all three. A caller therefore cannot mint a row identity out of
 * a match that was not found — the compiler stops it.
 *
 * A miss with `matches > 0` is the honest end of a walk: no match THAT WAY, and
 * some the other way. Nothing here wraps; the caller decides to ask again from
 * the other end, and can say so in words.
 */
export type FindResult =
  | {
      /**
       * The RESOLVED predicate SQL for the view the find ran over — a
       * DESCRIPTOR, exactly as `EvaluateResult.sql` is: what rows the find could
       * see, not proof that SQL ran. The text searched for is NOT in it; the
       * descriptor describes the VIEW, and the view is what a receipt names.
       */
      readonly sql: string;
      /** How many rows in the whole view hold the text — the count a reader is told, whatever direction they walked. */
      readonly matches: number;
      /** No match in that direction. */
      readonly position: null;
    }
  | {
      /** The view descriptor, as above. */
      readonly sql: string;
      /** How many rows in the whole view hold the text. */
      readonly matches: number;
      /** The match's position in the view — 0-based, so it IS the `offset` a window opens at to show it. */
      readonly position: number;
      /** 1-based among the matches, in view order — "match 3 of 12" is this and `matches`. */
      readonly ordinal: number;
      /** The found row's index in the table's SOURCE order — the same fact `EvaluateResult.indices` carries, and what a positional row identity is made of. */
      readonly index: number;
      /** The found row, whole: `columns` says where to LOOK, not what to answer with, so the caller can read its own identity (a key column) off it. */
      readonly row: Row;
    }
