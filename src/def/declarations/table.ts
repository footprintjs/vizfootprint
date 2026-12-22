import type { Row, Engine } from '../../data/index.js';
import type { AbsenceDecl } from './absence.js';
import type { ColumnDecl } from '../../encoding/types.js';
import type { SourceDecl } from '../../source/types.js';

// ── The def schema (mosaic-spec superset). ─────────────────────────────────────

/**
 * What the CALLER states about how a table's rows were produced — the bucket
 * they cover, how they were collapsed, how many source points went in.
 *
 * STATED, never inferred: a row array cannot reveal that it was downsampled
 * (100 daily means and 100 raw readings are byte-identical in shape), so
 * vizfootprint refuses to guess and instead carries what the source said.
 * Absent means the source said nothing — which is NOT the same as "raw", and
 * is rendered as no caption at all (`seriesCaption` returns `null`).
 *
 * Every field is a caller-supplied string echoed verbatim, never parsed (R12):
 * vizfootprint does not know what `'5m'` or `'p95'` mean and does not pretend to.
 */
export interface SeriesGrain {
  /** The span each row covers, in the caller's own words — `'day'`, `'5m'`, `'raw'`. */
  readonly bucket?: string;
  /** How points were collapsed into a bucket, in the caller's own words — `'mean'`, `'p95'`, `'last'`. */
  readonly reducer?: string;
  /** How many source points went in before collapsing. Non-negative. */
  readonly collapsedFrom?: number;
  /** Anything else the source wants shown under the chart. Echoed verbatim. */
  readonly note?: string;
}

/** One table's data source — a Mosaic-spec `data` entry, superset (D24 engine key). */
export interface DataSourceDef {
  /** Inline row objects. Mutually exclusive with `csv`. */
  readonly rows?: readonly Row[];
  /** CSV text (parsed by `src/data/csv`). Mutually exclusive with `rows`. */
  readonly csv?: string;
  /** D24 engine key: `memory` | `wasm` | `server` | `auto`. Default `memory`. */
  readonly engine?: Engine;
  /** Memory engine internal storage layout (pass-through; default `row`). */
  readonly layout?: 'row' | 'column';
  /**
   * Source metadata: what the caller STATES about this table's granularity
   * (see {@link SeriesGrain}). Inert declarative data — it never changes a
   * clause, a commit, or a query; it exists so a downsampling fact can be
   * rendered as a caption instead of silently misread as raw detail.
   */
  readonly grain?: SeriesGrain;
  /**
   * Which column carries this table's ABSENCE state, and the vocabulary it
   * speaks (see {@link AbsenceDecl}). Declared, never inferred: a value in
   * that column is a fact the SOURCE established, and the validator refuses
   * to let the column bind to a numeric channel — "unavailable" is not a low
   * number.
   *
   * A LIST when silence belongs to a column and not to the row: a
   * `measurements` table whose radius was measured, whose mass is a published
   * bound and whose period was never taken has three state columns, each
   * naming the value columns it `governs`. One reading answers all of them
   * (`../../data/silence.ts` · `silenceOfDecl`), and every reader asks that.
   */
  readonly absence?: AbsenceDecl | readonly AbsenceDecl[];
  /**
   * What the caller STATES about its columns for the encoding plane — a role
   * (`identifier | dimension | measure`), a scale, a label. The absence
   * column's role is derived from `absence`; everything else is declared or
   * absent, never guessed (see src/encoding/README.md).
   */
  readonly columns?: Readonly<Record<string, ColumnDecl>>;
  /**
   * Where the rows come from, as three tags (see src/source/README.md):
   * `format` (rows | csv | json), `via` (inline | file | http | host), `at`. Mutually
   * exclusive with `rows` / `csv`, which say `{ format, via: 'inline' }` the
   * short way. A non-inline source needs `buildDashboardAsync`.
   */
  readonly source?: SourceDecl;
  /**
   * The row identity column, if the table has one. With it a refresh can say
   * what was added, updated and removed; without it a refreshed table is
   * "replaced" and nothing is guessed (the no-row-key law).
   */
  readonly key?: string;
  /**
   * **Experimental.** The columns that say what a row is inside of, outermost
   * first, such as `['area', 'dept']`. Needs a `key` (`../README.md`, "Levels").
   */
  readonly levels?: readonly string[];
  /** **Experimental.** True when the table has a row for each box: a row whose key is its last level value describes that box. Needs `levels`. */
  readonly boxRows?: boolean;
  /**
   * THE ACT THAT FILLS THIS TABLE — the fourth way rows arrive, and the only
   * one with no carrier. Mutually exclusive with `rows`, `csv` and `source`:
   * a table's rows come from one place (`../README.md`, "A table filled by an
   * act").
   *
   * It names a declared analysis (`def.analyses`) whose channel is `table`, and
   * the ONLY thing this table takes from it is ROWS. Everything else above —
   * `columns`, `key`, `absence`, `grain`, `engine` — and every relation in
   * `def.relations` that names it are declared and judged exactly as a sourced
   * table's are, at the same door, by the same validator. Until the act is
   * performed the table is UNLANDED and every read of it is refused in a
   * sentence that names the act (`../actFilled.ts` · `unfilledTableRefusal`).
   *
   * Named `filledBy` and not `act`: an analysis record already names a table
   * (`AggregateDecl.table` — the parent an act READS), so `act` on this side
   * would be read two ways. `filledBy` can only mean the rows arrive.
   */
  readonly filledBy?: string;
}
