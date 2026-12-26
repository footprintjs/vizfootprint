import { resolveDerived, type DerivedColumn, type DerivedTable, type FilledTable } from '../../../data/index.js';
import type { LandedName } from '../../names/rule.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';

/** No derived column on this table — the shared empty answer {@link Session.derivedAt} hands back. */
export const EMPTY_DERIVED: ReadonlyMap<string, DerivedColumn> = new Map();

/** No derived table anywhere on this dashboard — the shared empty answer `derivedTablesAt` hands back. */
export const EMPTY_DERIVED_TABLES: ReadonlyMap<string, DerivedTable> = new Map();

export const EMPTY_FILLED_TABLES: ReadonlyMap<string, FilledTable> = new Map();

/**
 * A NAME THAT IS NOT HERE. An act of the log landed it, and this session's replay could not make that act again
 * (`../replay/notMade.ts`). On the path of that act the name stands for its answer. So nothing is under the name there,
 * and never what an older act left under it.
 */
export interface NotMadeName extends AbsentName {
  /** Where its values would be: the slot of the table they are for ({@link physicalTableOf}), and for a table its own name. */
  readonly slot: string;
}

/** What an act landed elsewhere and what is missing at a place, with that act. */
export interface AbsentName extends LandedName {
  readonly analysisId: string;
  readonly commitId: string;
  /** Nothing failed: the app handed in the rows of that act, or it read an answer that is missing for that reason. */
  readonly given: boolean;
}

type Landed = { readonly name: string; readonly commitId: string };

/** The act that a name stands for at a position. Its answer is here, or it is not. */
export type Standing = Landed | NotMadeName;

/** What each name stands for at a position: what the last act of its path landed under it, or that this is not here. */
function standing<T extends Landed>(session: LiveSession, entries: readonly T[], notMade: readonly NotMadeName[], at: string | null): Map<string, T | NotMadeName> {
  // WHY those come last: another session of this dashboard may hold a slot of the same commit id, and it is not this act's
  return resolveDerived<T | NotMadeName>(notMade.length === 0 ? entries : [...entries, ...notMade], branchPath(session, at).map((r) => r.id));
}

/** …the names that something stands under. */
function here<T extends Landed>(session: LiveSession, entries: readonly T[], notMade: readonly NotMadeName[], at: string | null): ReadonlyMap<string, T> {
  const names = standing(session, entries, notMade, at);
  for (const [name, landed] of names) if ('given' in landed) names.delete(name);
  return names as Map<string, T>;
}

/** …and the names that are not here. */
function gone(names: ReadonlyMap<string, Standing>): ReadonlyMap<string, NotMadeName> {
  const missing = [...names.values()].filter((landed) => 'given' in landed);
  return new Map(missing.map((name) => [name.name, name]));
}

const columnsNotMade = (session: LiveSession, slot: string): readonly NotMadeName[] => session.notMade.filter((name) => name.kind === 'column' && name.slot === slot);
const tablesNotMade = (session: LiveSession): readonly NotMadeName[] => session.notMade.filter((name) => name.kind === 'table');

/** Every column name that the acts before a position landed on one table, here or not. */
export function columnsStandingAt(session: LiveSession, table: string, at: string | null): ReadonlyMap<string, Standing> {
  const slot = physicalTableOf(session, table, at);
  return standing<Landed>(session, session.runtime.derived.forTable(slot), columnsNotMade(session, slot), at);
}

/** Every table name that they made, here or not: one an act cut, or one it filled. */
export function tablesStandingAt(session: LiveSession, at: string | null): ReadonlyMap<string, Standing> {
  return standing<Landed>(session, [...session.runtime.derivedTables.all(), ...session.runtime.filledTables.all()], tablesNotMade(session), at);
}

/** The column names of one table that are not here at a position. */
export function columnsGoneAt(session: LiveSession, table: string, at = session._cursor): ReadonlyMap<string, NotMadeName> {
  return gone(columnsStandingAt(session, table, at));
}

/** Every table that the acts before a position cut, here or not, in the order in which they first cut it. */
export function tablesCutAt(session: LiveSession, at = session._cursor): readonly string[] {
  return [...standing(session, session.runtime.derivedTables.all(), tablesNotMade(session), at).keys()];
}

/** The table names that are not here at a position. */
export function tablesGoneAt(session: LiveSession, at = session._cursor): ReadonlyMap<string, NotMadeName> {
  return gone(tablesStandingAt(session, at));
}

/**
 * What each derived column NAME means at the cursor, for one table: the one
 * resolution everything else reads. A name absent from this map is not
 * derived here — either it is declared source data (visible on every branch)
 * or it was computed on a branch the cursor is not on (visible nowhere here).
 * See `../../../data/README.md`.
 */
export function derivedAt(session: LiveSession, table: string, at?: string): ReadonlyMap<string, DerivedColumn> {
  const slot = physicalTableOf(session, table, at);
  const entries = session.runtime.derived.forTable(slot);
  if (entries.length === 0) return EMPTY_DERIVED; // fast path: nothing derived on this table
  return here(session, entries, columnsNotMade(session, slot), at ?? session._cursor);
}

// ── derived TABLES: the same resolution, one level out (`src/data/derivedTables.ts`) ──
/**
 * What each derived table NAME means at the cursor. The twin of
 * {@link derivedAt}, through the SAME {@link resolveDerived}: an aggregate
 * belongs to the act that made it exactly as a derived column does, so it is
 * visible on the branch that cut it, superseded by a later act of the same
 * name on that branch, and absent everywhere else.
 *
 * Flat, not per parent: a table's name is resolved dashboard-wide, because a
 * reader asking for `by_disease` has not said which parent it was cut from —
 * and two acts that cut that name are two tables whichever parents they read.
 */
export function derivedTablesAt(session: LiveSession, at = session._cursor): ReadonlyMap<string, DerivedTable> {
  const entries = session.runtime.derivedTables.all();
  if (entries.length === 0) return EMPTY_DERIVED_TABLES; // fast path: no act has cut a table
  return here(session, entries, tablesNotMade(session), at);
}

/**
 * The same resolution for the tables an act FILLS — a DECLARED table whose
 * rows arrived from a computation (`../../../data/filledTables.ts`). The registry
 * is the other one's twin, so the reading is the same reading: the fill
 * visible on the branch whose act landed it, superseded by a later fill of
 * that name on the branch, and absent everywhere else.
 *
 * WHY it is a SECOND map and not merged into the one above: what a DERIVED
 * table is (its name, its key, its edge to its parent) is minted from the
 * act's record, and what an act-FILLED table is, is declared. One map would
 * be one shape holding both answers, and every reader of it would have to
 * ask which kind it had before trusting a field.
 */
export function filledTablesAt(session: LiveSession, at = session._cursor): ReadonlyMap<string, FilledTable> {
  const entries = session.runtime.filledTables.all();
  if (entries.length === 0) return EMPTY_FILLED_TABLES; // fast path: no act has filled a declared table
  return here(session, entries, tablesNotMade(session), at);
}

/**
 * The slot a table NAME reads from at the cursor: a derived table's own
 * physical name, an act-filled table's, or the name itself. THE ONE
 * translator — every read of a table goes through it, so a derived table is
 * an ordinary table to every door above (`ask`, `columnsOf`, `viewQuery`),
 * and no door has to know the grammar `src/data/derivedColumns.ts` owns.
 *
 * The two registries can never both answer for one name: a DERIVED table may
 * not take a declared table's name (`writeTable` refuses it), and an
 * act-FILLED table's name is always a declared one. So the order of the two
 * lookups is a reading order, not a precedence.
 *
 * A name an act fills and has NOT filled on this branch resolves to itself —
 * the declared name, whose provider refuses every read in the words that name
 * the act (`../../../def/actFilled.ts` · `unfilledTableRefusal`). That is the whole
 * cursor law for an act-filled table, and it falls out of this one line.
 */
export function physicalTableOf(session: LiveSession, table: string, at?: string | null): string {
  return derivedTablesAt(session, at).get(table)?.physical ?? filledTablesAt(session, at).get(table)?.physical ?? table;
}

/**
 * Every physical column slot on the table a NAME reads at the cursor — the
 * whole set, across branches, which is what the row door drops by.
 *
 * Through {@link physicalTableOf} for the store's own reason: a column lands
 * in the SLOT its parent table had when the act ran, and a logical table name
 * is re-minted by every act that cuts it. Keyed by the name, a column landed
 * on `by_disease@s3` would still answer for the `by_disease@s9` a later act
 * cut — a slot the rows are not in, and one `effectiveColumnsOf` correctly
 * does not list, so the column door and the row door would disagree.
 */
export function derivedSlotsOf(session: LiveSession, table: string, at?: string): ReadonlySet<string> {
  return session.runtime.derived.physicalNames(physicalTableOf(session, table, at));
}
