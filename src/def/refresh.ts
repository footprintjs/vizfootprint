import type { RefreshDelta, ResourceProgressObserver, SourceRefusalReason } from '../source/index.js';

/** One table's answer to a refresh. */
export type RefreshOutcome =
  | { readonly unchanged: true; readonly version: string }
  | {
      readonly changed: true;
      readonly from: string;
      readonly to: string;
      readonly retrievedAt: string;
      readonly rows: number;
      readonly delta: RefreshDelta;
      /** Columns an analysis had materialised on the old rows, gone with them — re-run the analysis. */
      readonly materialisedLost?: readonly string[];
      /**
       * Derived TABLES an aggregate had cut from the old rows, gone with them —
       * and every table cut from those in turn. Reported by the names a person
       * knows, like `materialisedLost`, and for its reason: a table whose
       * parent moved cannot be replayed from its record against the new bytes
       * and still claim the version it was cut from.
       */
      readonly derivedLost?: readonly string[];
      /**
       * ACT-FILLED tables computed from the old rows, gone with them — the
       * twin of `derivedLost` at the other door (`./actFilled.ts`). Reported by
       * the names a person knows, and each is still DECLARED: it is simply
       * UNLANDED again, refusing every read in the words that name the act to
       * perform a second time.
       */
      readonly filledLost?: readonly string[];
    }
  | {
      readonly refused: true;
      /**
       * Why nothing moved: the carrier's own reason, `no-source` (nothing to
       * re-read), `not-reloadable` (there IS a source and it was read, but
       * the table's engine could not re-land the rows: it has no `replaceRows`
       * at all — a stub — or its backend refused the act, in the engine's own
       * words; see `refresh`), or `not-the-declared-table` (the source answered,
       * and what it answered carries none of the columns this table declares —
       * `./declaredTable.ts`; the rows in place are untouched), or `not-growing`
       * (the table declares `arrival: 'growing'` and this reading did not EXTEND
       * the one already landed — a row removed, changed, or no longer where it
       * was; `./growing.ts`. The rows in place are untouched here too, and the
       * declaration is what was false, not the data).
       */
      readonly reason: SourceRefusalReason | 'no-source' | 'not-reloadable' | 'not-the-declared-table' | 'not-growing';
      readonly message: string;
    };

/**
 * One RESOURCE's answer to a refresh. Three arms, not four: bytes either moved
 * or they did not, and there is no delta to report — a resource has no rows, so
 * nothing about it is addressable (the row-key law has nothing to say here).
 * `no-resource` is the one reason of its own: nothing to re-read under that
 * name, or a landing this build already refused.
 */
export type ResourceRefreshOutcome =
  | { readonly unchanged: true; readonly version: string }
  | { readonly changed: true; readonly from: string; readonly to: string; readonly retrievedAt: string; readonly bytes: number }
  | { readonly refused: true; readonly reason: SourceRefusalReason | 'no-resource'; readonly message: string };

/**
 * What a host may say when it asks for a refresh: **tell me how it is going**,
 * and **stop**.
 *
 * Both are for the case the resources packet deferred and this one answers — a
 * body large enough that a reader deserves to be told (the measured one: 169 MB,
 * still arriving after 60 s). Passing neither is byte-identical to a refresh
 * written before this type existed: no report is made and no signal is passed
 * to any carrier.
 */
export interface RefreshOptions {
  /**
   * Told as each declared RESOURCE's bytes arrive — a REPORT and never a record
   * (`../source/progress.ts`): nothing on it reaches the journal, the commit or
   * an answer, and an observer that throws cannot change what the refresh
   * reports. The progress names its own resource, so one observer serves them
   * all.
   *
   * A SYNCHRONOUS dashboard makes no report at all, and that is the truth rather
   * than a gap: it holds inline resources only, and an inline payload is the
   * def's own text — it never arrives over anything.
   */
  readonly onResourceProgress?: ResourceProgressObserver;
  /**
   * Cut this refresh off. A read in flight is refused `cancelled` by its
   * carrier, and **what is held stands**: a resource keeps yesterday's bytes and
   * its version, a table keeps its rows. A partially arrived resource lands no
   * version — that is the law, not a policy of this door (`../source/README.md`).
   */
  readonly signal?: AbortSignal;
}

export interface RefreshResult {
  readonly tables: Readonly<Record<string, RefreshOutcome>>;
  /**
   * The declared RESOURCES this refresh asked. ABSENT when it asked none (a def
   * that declares no resource, or a call that named only tables), so a result
   * from a def without resources is byte-identical to one written before they
   * existed.
   */
  readonly resources?: Readonly<Record<string, ResourceRefreshOutcome>>;
}

/**
 * One refresh as the DATA JOURNAL keeps it: a dashboard-level act (a refresh
 * swaps a table's rows for every session at once, so it is never a branch-scoped
 * commit), with when it ran and what every table answered. The journal lives
 * beside the commit log; `Overview.journal` serves it to every session.
 */
export interface RefreshRecord {
  /** When the refresh ran (ISO). */
  readonly at: string;
  /** The names asked, in the order asked — every table AND every declared resource when none was named. */
  readonly asked: readonly string[];
  readonly tables: Readonly<Record<string, RefreshOutcome>>;
  /** What each RESOURCE asked answered; absent when none was asked (see {@link RefreshResult.resources}). */
  readonly resources?: Readonly<Record<string, ResourceRefreshOutcome>>;
}
