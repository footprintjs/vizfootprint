/** The three execution engines D24 names, plus the policy-driven seam. */
export type Engine = 'memory' | 'wasm' | 'server' | 'auto';

/** The two engines a `DataProvider` VALUE can actually report as itself. `auto` only ever appears as a `chooseEngine` INPUT/output selection — a resolved provider is never self-tagged 'auto'. */
export type ResolvedEngine = Exclude<Engine, 'auto'>;

/** A single filterable data row. Values are borrowed, not cloned — do not mutate. */
export type Row = Record<string, unknown>;

/** The column type vocabulary a provider can report (duck-typed, sniffed for CSV/memory input). */
export type ColumnType = 'number' | 'string' | 'boolean' | 'date' | 'unknown';

/** A column known by its name. `type` is absent while the table holds no row to read one off. */
export interface NamedColumn {
  readonly name: string;
  readonly type?: ColumnType;
}

export interface ColumnInfo {
  readonly name: string;
  readonly type: ColumnType;
  /**
   * How many DISTINCT values the column holds, not counting a missing cell
   * (null, undefined — what an empty CSV cell reads as — `NaN`, an invalid
   * Date). Present only when whoever read the rows counted them exactly
   * (`describeTable` does; no built-in provider counts them yet), so an absent
   * count is "nobody counted", never "many".
   */
  readonly cardinality?: number;
  /** How many cells hold a value, by the same rule as {@link cardinality}. Absent when nobody counted. */
  readonly nonMissing?: number;
  /**
   * How many rows the two counts above were taken over, so `nonMissing` can be
   * read as a share ("10 of 315 rows have a value"). Absent when nobody said;
   * a reader never fills it from another column's count.
   */
  readonly rows?: number;
}

// ── Column facets (the encoding plane's input; see src/encoding/README.md) ──

/**
 * What a column IS to a chart, declared by the def (`DataSourceDef.columns`)
 * or derived: each of the table's declared STATE columns is `absence`; every other
 * role is stated, never guessed — a rule that needs a role simply does not
 * match a column that never declared one. `note` is free text a person wrote
 * beside the data (a comment, a description): the chart chooser never offers
 * one (`../encoding/propose.ts`).
 */
export type ColumnRole = 'identifier' | 'dimension' | 'measure' | 'absence' | 'note';

/** Which way a column's values are better, when a person said so: a lower error, a higher score. */
export type ColumnBetter = 'lower' | 'higher';

/** Where a column's values come from, when a person said so: a measurement, a model's prediction, or a computation over other columns. */
export type ColumnOrigin = 'measured' | 'predicted' | 'derived';

/** Discrete (categories, ids, states) or continuous (magnitudes, time). Derived from the type when not declared. */
export type ColumnScale = 'discrete' | 'continuous';

/**
 * WHAT A COLUMN MEANS — a role, a scale, a label, a unit. The ONE vocabulary
 * for that question; only the SPEAKER differs.
 *
 * A def states it about the table's own columns (`ColumnDecl`,
 * `../encoding/types.ts`). An ACT states it about a column it lands
 * (`OutputColumn`, `../analysis/types.ts`). Both are this interface plus a
 * `type` field, and the `type` field is the one thing they cannot share: a def
 * states a {@link ColumnType} and may omit it, while an act states its own
 * finer one ({@link import('../analysis/types.js').OutputColumnType} — `int`
 * apart from `float`) and must. Everything a chart reads is here, said once,
 * so a landed column and a declared one cannot end up with two vocabularies
 * for one question.
 *
 * EVERY FIELD IS OPTIONAL AND ABSENT RATHER THAN DEFAULTED. A speaker that
 * says nothing has claimed nothing — the encoding plane falls back to what it
 * always did (`../encoding/facets.ts` · `facetOf`), which is the only
 * inference in the vocabulary and is about the SCALE alone. A role is never
 * guessed from a type, in either direction and by either speaker.
 */
export interface ColumnMeaning {
  /** What the column IS: an identifier, a dimension, a measure. Never guessed. */
  readonly role?: ColumnRole;
  /**
   * Whether its values are buckets or magnitudes.
   *
   * THE FIELD THIS WHOLE VOCABULARY EXISTS FOR, on the act's side: a rank is
   * an integer and is NOT a magnitude — rank 6 is not six times rank 1 — so a
   * column of ranks left to `scaleOfType` is read as `continuous` and refused
   * by every channel that takes distinct values. See `../analysis/README.md`.
   */
  readonly scale?: ColumnScale;
  /** A display label, echoed verbatim (never parsed). */
  readonly label?: string;
  /**
   * The UNIT the values are in ('mg/dL', 'cases', 'USD'), echoed verbatim and
   * never parsed or converted. It exists so a shared scale can be refused (see
   * {@link ColumnFacet.unit}).
   */
  readonly unit?: string;
  /**
   * Which way the values are better ('lower' for an error, 'higher' for a
   * score). Declared, never guessed. The default ranking never moves a column
   * for it; it SAYS it, on every reason for the column
   * (`../encoding/recommend.ts` · `READING_SENTENCES`).
   */
  readonly better?: ColumnBetter;
  /** Where the values come from ('measured', 'predicted', 'derived'). Declared, never guessed. The default ranking reads it on a scatter only: a prediction on x, a measurement on y (`../encoding/recommend.ts`). */
  readonly origin?: ColumnOrigin;
  /** A group the column belongs to (the person's own word, echoed verbatim) — a family of columns, not a column whose values repeat. The default ranking never reads it; a host's own ranking may. */
  readonly group?: string;
}

/**
 * One column as the SESSION resolved it at the cursor: the store's reading
 * ({@link ColumnInfo}), plus what the ACT that landed it said it lands, when
 * an act landed it and said anything.
 *
 * WHY the declaration rides on the column rather than arriving beside it: the
 * one door that can answer "which act's column is this?" is the cursor
 * resolution itself (`../session/session.ts` · `effectiveColumnsOf`) — a
 * logical name is one act's on this branch and another act's on the next, and
 * a def has one entry for the name. So the act's word travels WITH the column
 * it is about, and every reader downstream keeps the signature it had.
 *
 * A declared SOURCE column never carries `landed`: nothing landed it. A
 * `ColumnInfo` is a `ResolvedColumn` that says nothing, which is why every
 * existing caller of `resolveFacets` is unchanged.
 */
export interface ResolvedColumn extends ColumnInfo {
  /** What the act that landed this column declared about it. Absent for a source column, and for an act that said nothing. */
  readonly landed?: ColumnMeaning;
}

/**
 * One column as the encoding plane sees it: the provider's type plus what the
 * def declared about it. The wire shape `whats_here` serves per column.
 */
export interface ColumnFacet {
  readonly field: string;
  readonly type: ColumnType;
  /** Present when the def declared (or derived) a role for this column. */
  readonly role?: ColumnRole;
  /** Present when declared, or derived from the type (number/date → continuous; string/boolean → discrete). */
  readonly scale?: ColumnScale;
  /**
   * Present when the def declared this column as one of the table's STATE
   * columns (`DataSourceDef.absence`): the vocabulary IT speaks, verbatim. An
   * agent reading `whats_here` learns that "unavailable" here is a kind of
   * silence, not a category like any other — and never a number.
   *
   * A table may have more than one, each with its own words, because silence
   * belongs to a column and not to the row (`./silence.ts`): `radius_state`
   * speaks of a radius and says nothing about a mass.
   */
  readonly absence?: readonly string[];
  /** A display label, echoed verbatim (never parsed). */
  readonly label?: string;
  /**
   * The UNIT the column's values are in ('mg/dL', 'cases', 'USD'), echoed
   * verbatim and never parsed or converted. It exists so a shared scale can be
   * refused: two layers on one frame may only share a channel when the columns
   * they bind speak the same unit (`../def/README.md`, "The frame"). Declared,
   * never guessed — a mismatch is refused only when BOTH columns declare one.
   */
  readonly unit?: string;
  /**
   * How many distinct non-missing values the column holds, carried from the
   * column's reading ({@link ColumnInfo.cardinality}) when it was counted, and
   * absent when it was not. A FACT about the data, never declared: the default
   * ranking policy reads it to offer a column of one value last
   * (`../encoding/recommend.ts`).
   */
  readonly cardinality?: number;
  /**
   * How many cells of the column hold a value, carried like
   * {@link cardinality}. The ranking needs both: one distinct value across two
   * rows or more cannot vary, while one row proves nothing.
   */
  readonly nonMissing?: number;
  /** How many rows the counts were taken over ({@link ColumnInfo.rows}); absent when nobody said. */
  readonly rows?: number;
  /** Which way the values are better, when declared ({@link ColumnMeaning.better}). */
  readonly better?: ColumnBetter;
  /** Where the values come from, when declared ({@link ColumnMeaning.origin}). */
  readonly origin?: ColumnOrigin;
  /** The column's group, when declared ({@link ColumnMeaning.group}). */
  readonly group?: string;
}
