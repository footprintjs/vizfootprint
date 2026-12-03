/**
 * THE PORT the session hands the claim reader: the few facts of the record a
 * check needs, and the one engine read. The reader never holds the session,
 * never moves the cursor and never writes a commit — it can only ask these.
 */
import type { CommitRecord } from '../../log/index.js';
import type { PredicateClause } from '../../data/index.js';
import type { ClaimMeasure, NotCheckedReason, ProseClaim } from '../../prose/index.js';

/** What a table is NOW, for the judgement of whether an old position can be read again. */
export interface TableNow {
  /** The data version the table's source vouches for now; absent = nothing versions the table, and its rows never move. */
  readonly version?: string;
  /** The source declares `arrival: 'growing'`: a new reading only appends, so a recorded extent still names the same rows. */
  readonly growing: boolean;
  /** The table is not a declared one with its own rows: an aggregate cut it, or an act fills it. */
  readonly computed: boolean;
  /** The names of the columns an act computed on this table. */
  readonly derivedColumns: ReadonlySet<string>;
}

/**
 * Every id below is asked AS STORED: a replay does not judge a ref, so an id
 * may be any value, and the answer for one the store does not hold is
 * `undefined` / `false`, never a throw.
 */
export interface ClaimPort {
  /** The table a claim that names none counts, when the dashboard declares only one ({@link ClaimPort.tables}). */
  readonly defaultTable: string;
  /** The tables the dashboard declares. */
  readonly tables: readonly string[];
  /** The commit with this id, when the log holds it. */
  commit(id: unknown): CommitRecord | undefined;
  /** The commit the bookmark the store holds under this id marks; asked only for a ref with no claim (a claim is never made about a bookmark). */
  bookmark(id: unknown): string | undefined;
  /** Does the store hold this saved selection? */
  savedHeld(id: unknown): boolean;
  /** The table now; `undefined` = the dashboard holds no table of that name (none declared, and no act cut one on any branch). */
  tableNow(table: string): TableNow | undefined;
  /** The clauses in force at that commit that reach the table — before {@link ClaimPort.judgeable}. */
  clausesAt(commitId: string, table: string): readonly PredicateClause[];
  /**
   * Of those, the ones the table can judge: a clause naming a column the table
   * does not have is dropped, by the SAME function the live count calls
   * (`session.ts` · `judgeableOn`), so a count at a commit and a count at the
   * cursor apply one law.
   */
  judgeable(table: string, clauses: readonly PredicateClause[]): Promise<readonly PredicateClause[]>;
  /**
   * Does any clause in force at that commit — every view's and every layer's,
   * not only those {@link ClaimPort.clausesAt} gives — reach the table across
   * a declared relation (`./relationFilter.ts` · `filterTravelsTo`)? A chart
   * on the table applies such a clause and the count here does not.
   */
  relationFilterAt(commitId: string, table: string): Promise<boolean>;
  /** How many rows those clauses keep, bounded by an extent; null = the engine did not answer. */
  count(table: string, clauses: readonly PredicateClause[], extent: number | undefined): Promise<number | null>;
}

/** A position a measure may be read at: the table, the clauses then in force, and the extent the commit recorded. */
export interface Stand {
  readonly table: string;
  readonly clauses: readonly PredicateClause[];
  readonly extent?: number;
}

/** What a measure read: the number, or why there is none. */
export type Reading = { readonly value: number } | { readonly reason: NotCheckedReason };

/**
 * ONE STRATEGY PER MEASURE: how to read a claim's number at a position.
 * A second measure needs, exactly: its word in `CLAIM_MEASURES`
 * (`../../prose/claim.ts`; `ProseClaim.measure`, the door and its sentence
 * read that list); a reader in its own file here and its entry in
 * `./readers.ts` (the compiler asks for it); and its word in the
 * `viz.dispatch` schema text (`../../agent/toolMenu/dispatchSchema.ts`),
 * which moves the tool menu's pinned digest. A measure that is not a count
 * of rows also needs a read this port does not have (`count` is its only
 * read), provided by `session.ts` · `claimPort` — and, if its value need
 * not be a whole number, a change of the door's value rule.
 */
export interface MeasureReader {
  readonly measure: ClaimMeasure;
  read(claim: ProseClaim, stand: Stand, port: ClaimPort): Promise<Reading>;
}
