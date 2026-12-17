/** A group-by summary as a new queryable table (`groupByAnalysis`). */
export interface GroupByDecl {
  readonly builtin: 'groupBy';
  /** The column whose values become the groups. */
  readonly by: string;
  /** The column averaged per group. */
  readonly measure: string;
  /** The summary table's name. Default `by_<by>`. */
  readonly name?: string;
  /** The analysis id (also the hypothesis id). Default `groupby:<by>:<measure>`. */
  readonly id?: string;
}

/**
 * Pearson correlation as a scalar, with its p-value (`correlationAnalysis`).
 *
 * The factory's `pValue` judge is a FUNCTION and so has no spelling here: a
 * declared correlation takes the built-in judge, the exact t test on n − 2
 * degrees of freedom (`correlationPValue`, valid from 3 rows; below that the
 * pair is not tested). A caller who wants their own judge is writing code,
 * and passes the module.
 */
export interface CorrelationDecl {
  readonly builtin: 'correlation';
  readonly x: string;
  readonly y: string;
  /** Default `corr:<x>:<y>`. */
  readonly id?: string;
  /** Provenance branch stamped on the emitted hypothesis (R8). */
  readonly branchId?: string;
}

/** An OLS regression line as a geometry layer (`regressionAnalysis`). */
export interface RegressionDecl {
  readonly builtin: 'regression';
  readonly x: string;
  readonly y: string;
  /** The layer's name. Default `reg_<x>_<y>`. */
  readonly layer?: string;
  /** The honesty floor — below this row count no line is fitted. Default 10. */
  readonly minPoints?: number;
  /** Default `reg:<x>:<y>`. */
  readonly id?: string;
}

/** Deterministic quantile-bin clustering as a new int column (`clusteringAnalysis`). */
export interface ClusteringDecl {
  readonly builtin: 'clustering';
  /** The column the bins are cut from. */
  readonly column: string;
  /** How many bins. A whole number of at least 1. */
  readonly k: number;
  /** The table the column is written into. Default `data`. */
  readonly table?: string;
  /** The column written. Default `cluster_id`. */
  readonly outColumn?: string;
  /** Default `cluster:<column>:k<k>`. */
  readonly id?: string;
}

/**
 * An arithmetic expression over this table's number columns, as a new column
 * (`formulaAnalysis`).
 *
 * The only builtin whose whole content is a sentence a PERSON typed, which is
 * why `expression` is judged twice and both times before anything moves: the
 * grammar judges it here, at declaration (a token outside the grammar is a
 * sentence naming it and its position), and the session judges the columns it
 * names against the table it will read. See `../../analysis/README.md`.
 */
export interface FormulaDecl {
  readonly builtin: 'formula';
  /** `cases / population * 1000` — arithmetic, column names, and abs/log/max/min/round. Nothing else. */
  readonly expression: string;
  /** The column it writes. */
  readonly name: string;
  /** The table the column is written into. Default `data`. */
  readonly table?: string;
  /** What the column is declared as — `int` or `float`. Default `float`. */
  readonly type?: 'int' | 'float';
  /** Default `formula:<name>`. */
  readonly id?: string;
}

/**
 * A seeded stress layout, as two derived columns on the nodes table
 * (`layoutAnalysis`).
 *
 * The only builtin that READS A SECOND TABLE: the ties live on the edges
 * table, and a declared relation between the two is the permission to read
 * them (`../README.md`, law 6). `algo` is required although there is one
 * algorithm today — the act must say what it did, not leave a reader to infer
 * it from the version of the library that happened to run.
 */
export interface LayoutDecl {
  readonly builtin: 'layout';
  /** Which algorithm. `stress` — seeded SGD stress majorization. */
  readonly algo: 'stress';
  /** The nodes table: read whole, and written back onto. Default `nodes`. */
  readonly table?: string;
  /** The related table holding the ties. Default `edges`. */
  readonly edges?: string;
  /** The nodes table's key column. Default `id`. */
  readonly key?: string;
  /** The edges table's endpoint columns. Default `source` / `target`. */
  readonly from?: string;
  readonly to?: string;
  /** The seed the positions come out of. Default 1. */
  readonly seed?: number;
  /** How many SGD passes. Default 30. */
  readonly iterations?: number;
  /** The columns written. Default `x` / `y`. */
  readonly xColumn?: string;
  readonly yColumn?: string;
  /** Default `layout:<algo>:<table>`. */
  readonly id?: string;
}
