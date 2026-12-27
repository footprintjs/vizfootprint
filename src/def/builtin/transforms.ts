import type { KeyedPair } from '../../derive/keyedValues.js';
import type { DerivedColumnDecl, Expr, Measure } from '../../derive/types.js';
import type { Receipt } from '../receipt.js';
import type { RankAnalysisOptions } from '../../analysis/rankOptions.js';

/**
 * Columns fetched from a related table, as new derived columns on this one
 * (`bringOverAnalysis`).
 *
 * The record names the two tables and WHAT to fetch — never HOW to join them.
 * That is read off the declared relations pointing from `table` at `from`, so
 * `edges.source → nodes.id` is what makes `source_x` exist and a record cannot
 * quietly invent a join nobody declared. See `../README.md` law 6.
 */
export interface BringOverDecl {
  readonly builtin: 'bringOver';
  /** The table WRITTEN — the one holding the pointing columns (e.g. `edges`). */
  readonly table: string;
  /** The related table READ (e.g. `nodes`). */
  readonly from: string;
  /** The columns fetched from it — one produced column per join × name, spelled `<relationColumn>_<column>`. */
  readonly columns: readonly string[];
  /** Default `bring:<table>:<from>`. */
  readonly id?: string;
}

/**
 * A DECLARED column — the closed grammar of `../../derive/`, as a new column
 * (`deriveAnalysis`).
 *
 * The formula record beside it is the same act said as a SENTENCE somebody
 * typed; this one is the same act said as a TREE, which is what lets it hold
 * comparisons, conditionals, strings, dates and a calendar — none of which
 * arithmetic text can spell. Both land through `analyze`, because a computed
 * column is an analysis: it reads one table, produces the columns channel, and
 * carries its whole declaration on the commit.
 *
 * The record names no absence column and no join. The absence vocabulary is the
 * DEF's (`data[table].absence`) and arrives beside the record as context, for
 * the same reason `bringOver` names no join: a record that could name its own
 * would name one nobody declared. See `../README.md` law 6.
 */
export interface DeriveDecl {
  readonly builtin: 'derive';
  /** The column it writes. It may never take a source column's name — the session judges that. */
  readonly name: string;
  /**
   * The declaration: `{ ops, kind, expr, over? }`. Judged against the table it
   * reads at the door, in a sentence.
   *
   * `over` is what a reducer runs over — `{ groupBy, where? }` — so a share of a
   * total or a deviation from a group's mean is one record like any other.
   */
  readonly column: DerivedColumnDecl;
  /** The table the column is written into. Default `data`. A record an act brings to a dashboard that declares no such table is given the one the act reads. */
  readonly table?: string;
  /** Default `derive:<table>:<name>` — TABLE-SCOPED, so two tables deriving `rate` are two acts and not one. */
  readonly id?: string;
  /**
   * How the column was made, as a small free-form record (formula name,
   * parameters, digests of the inputs) — stored with the declaration, so it
   * rides the commit and is served back unchanged. Judged as data and bounded
   * at the door (`../receipt.ts`); never interpreted.
   */
  readonly receipt?: Receipt;
}

/**
 * A KEYED column — values a host computed, one per key, landed as a real
 * column joined on the table's DECLARED key (`../../calculations/derived/keyed.ts`).
 *
 * The derive record's twin for a column the grammar cannot compute from the
 * row: a score, a rank or a cluster made outside this library. The pairs are
 * DATA on the record, so the commit carries them and a replay lands the same
 * column from the log alone. The record names no key, for the reason
 * `bringOver` names no join: the key is the def's (`data[table].key`), handed
 * in beside the record. The join's counts (rows matched, rows missing, pairs
 * whose key no row holds, and the first of those keys) ride on the act's
 * output.
 */
export interface KeyedColumnDecl {
  readonly builtin: 'keyedColumn';
  /** The column it writes. It may never take a source column's name — the session judges that. */
  readonly name: string;
  /** The `(key → value)` pairs: distinct keys (text or finite numbers), values all of one kind (finite numbers, text or true/false). */
  readonly values: readonly KeyedPair[];
  /**
   * The table the column is written into, and whose declared key it is joined
   * on. Required: a key is declared per table, and a record that left its
   * table to whichever session reads it could join on another table's key.
   */
  readonly table: string;
  /** Default `keyed:<table>:<name>`. */
  readonly id?: string;
  /** How the values were made — see {@link DeriveDecl.receipt}. */
  readonly receipt?: Receipt;
}

/**
 * An AGGREGATE — a derived TABLE of one row per group, cut from the parent's
 * rows visible at the cursor (`../../calculations/derived/aggregate.ts`).
 *
 * The derive record's twin: the same op grammar, the same absence context
 * riding beside it, the same judge — but it lands a table beside the parent
 * rather than a column on it. The measures ARE the derive reducers, so a
 * measure is `{ as, expr }` with a reducer tree and nothing else; the group
 * columns become the derived table's columns and, when there is exactly one,
 * its key — from which the session MINTS the relation back to the parent. A
 * record that could name its own relation could name one nobody declared.
 *
 * The rows are never on the record: a replay recomputes them from these bytes
 * over the parent as it stands, and labels the replay by the data version the
 * commit carries.
 */
export interface AggregateDecl {
  readonly builtin: 'aggregate';
  /** The derived table it lands. It may never take a declared table's name — the session judges that. */
  readonly name: string;
  /**
   * The parent table it is about, whose absence vocabulary it keeps. Left out, that is the table the act reads.
   * It does not choose the rows: an act reads the table it names itself (`DeclareAnalysisOptions.table`), else the
   * session's default one.
   */
  readonly table?: string;
  /** The op-vocabulary version the measures and the filter are written against. */
  readonly ops: number;
  /** The group columns, in order. `[]` is the whole table as one row, said out loud. */
  readonly groupBy: readonly string[];
  /** The measures — `{ as, expr }`, each `expr` a reducer tree — in the order they land as columns. */
  readonly measures: readonly Measure[];
  /** Which parent rows go in. Absent means every row visible at the cursor. */
  readonly where?: Expr;
  /** Default `aggregate:<table>:<name>` — TABLE-SCOPED, as the derive record's is. */
  readonly id?: string;
}

/**
 * A ROLLUP: a number from another table on each row of this one
 * (`../../calculations/derived/rollup/README.md`). The mirror of {@link BringOverDecl}: the
 * declared relation pointing from `from` at `table` is the join.
 */
export interface RollupDecl {
  readonly builtin: 'rollup';
  /** The table WRITTEN: the one the relation points at. */
  readonly table: string;
  /** The table READ: the one whose rows point here. */
  readonly from: string;
  /** Which declared relation to follow, by the column of `from` that points here. Needed only when more than one does. */
  readonly by?: string;
  /** The measures an aggregate takes, each a column here under its own name. */
  readonly measures: readonly Measure[];
  /** Which rows of `from` count. Absent means every row the act reads. */
  readonly where?: Expr;
  /** The op-vocabulary version the trees are written against. Absent means 1. */
  readonly ops?: number;
  /** Default `rollup:<table>:<from>`. */
  readonly id?: string;
}

export interface RankDecl extends RankAnalysisOptions { readonly builtin: 'rank' }
