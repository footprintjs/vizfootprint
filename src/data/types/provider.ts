import type { ResolvedEngine, ColumnInfo, Row } from './columns.js';
import type { RefreshDelta } from '../delta.js';
import type { PredicateClause } from './clauses.js';
import type { EvaluateOptions, EvaluateResult, FindOptions, FindResult } from './query.js';

// ── R14: honest capability declaration + typed rejection. ─────────────────

export interface DataProviderCapabilities {
  /** Does this engine actually EXECUTE the resolved SQL against a real query engine (vs. evaluating predicates in JS)? */
  readonly canEvaluateSQL: boolean;
  /** Can `materializeColumn` land a new column (R11's landing spot)? */
  readonly canMaterialize: boolean;
  /** Soft cap this engine is comfortable with, if any. `undefined` = no declared cap. */
  readonly maxRows?: number;
  /** Can `evaluate` honour a `sort`? Absent = no (the stub engines); the memory engine sorts in JS over a cached permutation. */
  readonly canSort?: boolean;
  /**
   * Can this engine answer {@link DataProvider.find}? ABSENT = NO — a provider
   * written before find existed declares nothing and is refused in words, never
   * silently walked over in JavaScript by a caller filling the gap.
   */
  readonly canFind?: boolean;
  /**
   * Can this engine RE-LAND a table's rows in place ({@link DataProvider.replaceRows})
   * and answer what changed? ABSENT = NO — the stub engines declare nothing and a
   * refresh refuses them in words, never by rebuilding the table on another engine.
   */
  readonly canReland?: boolean;
}

/** Typed reason codes — every rejection names one; never a bare `false`/`undefined`. */
export type RejectionReason =
  /** This engine does not do this at all in this version: a typed stub with no backend (`server`), or a door an engine declares shut (`canMaterialize: false`). */
  | 'not-implemented'
  /**
   * A backend handle (Coordinator / DuckDB-WASM connection) was required but
   * not supplied — OR it was there and the exchange with it failed: a statement
   * the backend refused (its own error quoted in `detail`), an opener that
   * threw, a count that came back without a number. Admission capacity has its
   * own reason below. For connection or driver failures, `detail`
   * is the only place that says WHICH — read it, never branch on this word
   * alone to mean "pass a connection".
   */
  | 'no-backend-connection'
  /** The connection is at capacity. The refused operation was never dispatched. */
  | 'backend-busy'
  /** The named table is not known to this provider. */
  | 'unknown-table'
  /** The clause's `field` is not a column of the named table. */
  | 'unknown-column'
  /** `materializeColumn`'s `values` length does not match the table's row count. */
  | 'row-count-mismatch'
  /** The clause carries a literal type this engine cannot honestly render as SQL (e.g. a nested object). */
  | 'unsupported-literal'
  /** `evaluate` was asked to sort and this engine cannot (`capabilities.canSort` is not true). */
  | 'unsupported-sort'
  /** `evaluate`'s window is malformed: a negative or fractional `offset` or `limit`. */
  | 'bad-window'
  /** `find`'s ask is malformed: no text once trimmed, a negative or fractional `from`, a direction that is neither way, or an empty `columns` list. */
  | 'bad-find';

export interface DataProviderRejection {
  readonly ok: false;
  readonly engine: ResolvedEngine;
  readonly operation: 'evaluate' | 'find' | 'materializeColumn' | 'replaceRows' | 'tables' | 'columns';
  readonly reason: RejectionReason;
  /** Human-facing detail. INERT — never parsed, never dispatched on (R12 firewall reused). */
  readonly detail?: string;
}

/** Build a typed rejection. The one constructor every provider funnels through — no ad hoc shapes. */
export function reject(
  engine: ResolvedEngine,
  operation: DataProviderRejection['operation'],
  reason: RejectionReason,
  detail?: string,
): DataProviderRejection {
  return detail !== undefined
    ? { ok: false, engine, operation, reason, detail }
    : { ok: false, engine, operation, reason };
}

/**
 * THE package's one `{ ok: false }` guard — `src/selection` re-exports it
 * rather than redefining it. WHY a structural predicate and not
 * `value is DataProviderRejection`: TS narrows a union by filtering its members
 * against the predicate, so `EvaluateResult | DataProviderRejection` still
 * narrows to `DataProviderRejection` and `CauseClause | SelectionRejection` to
 * `SelectionRejection`; a nominal predicate here would let a caller with both
 * doors open narrow a port answer to the WRONG reason vocabulary, silently.
 */
export function isRejection(value: unknown): value is { readonly ok: false } {
  return typeof value === 'object' && value !== null && (value as { ok?: unknown }).ok === false;
}

// ── A reland: one act, one answer, computed where the rows live. ──────────

/**
 * What {@link DataProvider.replaceRows} answers when the rows are in place.
 *
 * `delta` is the ONE shape every engine owes for it ({@link RefreshDelta}):
 * counts and samples, never the rows. `columns` is the table's schema AFTER the
 * replace, read from the new rows (the memory engine's tally; the wasm engine's
 * re-DESCRIBE, or — when that cleanup step itself fails after the rows have
 * already moved — the staging table's own schema, read a moment before the
 * replace, which is byte-identical to it), so a caller that remembered the old
 * names can say which are gone without a second call.
 */
export interface RelandResult {
  readonly ok: true;
  readonly delta: RefreshDelta;
  readonly columns: readonly ColumnInfo[];
}

/** What a reland is told: the declared row key, if any — with it the delta is exact, without it the table is `replaced`. */
export interface RelandOptions {
  readonly key?: string;
}

// ── The DataProvider interface itself (D24 build step 1). ──────────────────

/**
 * A plain, honest surface over ONE of the three D24 engines. Every method is
 * `Promise`-returning — including on `memoryProvider`, which could answer
 * synchronously — so a caller can swap `engine` without touching call sites
 * (the D24 invariant: engine choice never changes commit semantics, and it
 * must not change the CALLING code's shape either).
 */
export interface DataProvider {
  readonly engine: ResolvedEngine;
  readonly capabilities: DataProviderCapabilities;

  /**
   * Known table names. Typed to allow rejection (not just `evaluate`/
   * `columns`) for the same reason a real server/wasm engine can genuinely
   * fail to ENUMERATE tables (a dropped connection, an unauthenticated
   * session) even though `memoryProvider` never does — R14 consistency
   * across all four methods, not a per-method special case.
   */
  tables(): Promise<readonly string[] | DataProviderRejection>;

  /** Column info for one table, or a typed rejection if the table is unknown. */
  columns(table: string): Promise<readonly ColumnInfo[] | DataProviderRejection>;

  /**
   * Evaluate a predicate clause against a table. `clause: null` means "no
   * filter" — matches every row, mirroring an inactive/cleared Mosaic clause.
   * A LIST of clauses is their AND — the whole live selection in one query,
   * so the session never folds rows in JavaScript after the engine answered.
   */
  evaluate(
    table: string,
    clause: PredicateClause | readonly PredicateClause[] | null,
    options?: EvaluateOptions,
  ): Promise<EvaluateResult | DataProviderRejection>;

  /**
   * WHERE IS THE NEXT MATCH — the one question a consumer cannot answer for
   * itself without walking the table (see {@link FindOptions}).
   *
   * OPTIONAL, and the option is the honesty: a provider that cannot answer it
   * leaves the method off and declares `capabilities.canFind` absent/false, and
   * the caller refuses in words (`unsupported-find` at the session door). It is
   * a READ in the strictest sense — the view is unchanged, nothing is staged,
   * and the answer is a POSITION plus the counts a reader is owed.
   *
   * Refusals are the same vocabulary `evaluate` speaks: `unknown-table`,
   * `unknown-column` for a column the table lacks, `unsupported-sort` for an
   * engine that cannot order, and `bad-find` for a malformed ask.
   */
  find?(
    table: string,
    clause: PredicateClause | readonly PredicateClause[] | null,
    options: FindOptions,
  ): Promise<FindResult | DataProviderRejection>;

  /**
   * REPLACE A TABLE'S ROWS IN PLACE, AND SAY WHAT CHANGED. The refresh law
   * (src/data/README.md): a refresh is one act with one answer, and the engine
   * that HOLDS the rows computes it — the memory engine diffs its arrays, the
   * wasm engine lands a staging table and asks SQL; no row leaves either.
   *
   * OPTIONAL, the way `find` is: an engine that cannot re-land leaves the method
   * off and `capabilities.canReland` absent, and the caller refuses in words.
   * The provider stays the SAME object across the act, so nothing that holds a
   * reference to it goes stale; every cache it keeps over the old rows (a sort
   * permutation, a remembered schema) is dropped by the act itself.
   *
   * The compare runs over the columns the NEW rows carry: a column the old rows
   * had and the new do not is stripped before the compare (a column an analysis
   * materialised is not in the new bytes, and is reported by the caller, never
   * read as "every row updated"); a column the new rows ADD is a change to every
   * row that carries it.
   */
  replaceRows?(table: string, rows: readonly Row[], options?: RelandOptions): Promise<RelandResult | DataProviderRejection>;

  /**
   * R11's landing spot: land a computed column (e.g. an L3 analysis output)
   * back into the table so it re-enters the data space as an ordinary,
   * filterable column. `values` must align positionally with the table's
   * existing row order.
   */
  materializeColumn(
    table: string,
    name: string,
    values: readonly unknown[],
  ): Promise<{ readonly ok: true } | DataProviderRejection>;
}
