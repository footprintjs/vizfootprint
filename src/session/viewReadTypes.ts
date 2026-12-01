import type { ColumnInfo, DataProvider, DataProviderRejection, FindOptions, FindResult, PredicateClause } from '../data/index.js';
import type { ReachingClause, ViewQueryResult } from './types.js';

/**
 * A read that did not answer: the sentence a gap quotes, and the engine's own
 * rejection when there WAS an engine to reject it.
 *
 * The second half is what tells the two failures apart. An engine that refused
 * the rows means the act was never performed and nothing is known — UNAVAILABLE
 * (`../analysis/types.ts`). No provider at all means there was nothing to ask,
 * which is the judge's business, not the data's.
 */
export interface ReadRefusal {
  readonly rejected: string;
  readonly rejection?: DataProviderRejection;
}
/**
 * WHAT A VIEW SEES, resolved once by `viewClauses` and read by every door that
 * asks a question ABOUT a view's rows (`viewQuery`, `findInView`).
 *
 * WHY the provider and the version travel together: they are read in the same
 * instant, and the version is re-checked after the answer — a refresh that
 * landed in between is a moved version (`version-moved`), never a misdated
 * answer.
 */
export interface ViewReach {
  readonly ok: true;
  readonly table: string;
  readonly provider: DataProvider;
  readonly version: string | null;
  /** Whether the ask carries a real order — the one place that judges it, so two doors cannot disagree about what "no sort" is. */
  readonly sorted: boolean;
  /**
   * The table's columns AT THE CURSOR, read ONCE here — or the engine's
   * refusal. WHY it rides the reach: the narrowing law below is judged against
   * this reading, and both read doors project their window from it, so a
   * second read could describe a table the clauses were never judged against.
   */
  readonly columns: readonly ColumnInfo[] | ReadRefusal;
  /** Every clause that reached the consumer, with its response — narrowed ones carrying their reason (law 3). */
  readonly clauses: readonly ReachingClause[];
  /** Just the ones that RESTRICT the rows, as the engine takes them — a narrowed clause restricts nothing. */
  readonly filters: readonly PredicateClause[];
  /** The declared (or act-minted) row key, when the table has one. */
  readonly key?: string;
}

/** …and the refusal, in `ViewQueryResult`'s own words — a vocabulary `FindInViewResult` also speaks, so either door can hand it straight back. */
export type ViewReachRefused = Extract<ViewQueryResult, { ok: false }>;

/**
 * The data port's FIND door, already bound to the provider that owns it.
 *
 * WHY bound and passed rather than reached through the provider inside
 * `askFind`: the method is OPTIONAL on the port, so the only place that may
 * decide a provider has one is the door that refuses the providers that do not
 * (`findInView`). Binding keeps a host's own provider working whether its
 * methods close over their state or read `this`.
 */
export type FindDoor = (table: string, clause: PredicateClause | readonly PredicateClause[] | null, options: FindOptions) => Promise<FindResult | DataProviderRejection>;
