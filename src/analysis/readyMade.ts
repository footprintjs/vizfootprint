/**
 * THE FUNCTIONS THAT MAKE A CALCULATION, AS AN APP IMPORTS THEM: with the engine in the same download, so a module made
 * here can build its chart before it ever ran (`correlationAnalysis({ x, y }).def.build()`). The core takes each one
 * from its own file instead, and a dashboard that only declares a calculation does without the engine until it runs one
 * (`./engine/README.md`).
 *
 * Loading this file hands the engine over, and does nothing else. In Node that is when `vizfootprint` is opened. A
 * bundler leaves the whole file out of a page that uses none of these functions (`sideEffects` in package.json), and
 * the engine with it. Each one is a function of its own here, so that using one does not bring the others.
 */
import { bringOverAnalysis as bringOver } from './bringOver.js';
import { clusteringAnalysis as clustering, correlationAnalysis as correlation, groupByAnalysis as groupBy, regressionAnalysis as regression } from './builtins.js';
import { defineAnalysis as define } from './defineAnalysis.js';
import { provideEngine } from './engine/index.js';
import * as parts from './engine/parts.js';
import { formulaAnalysis as formula } from './formula.js';
import { layoutAnalysis as layout } from './layout.js';
import { rankAnalysis as rank } from './rank.js';
import { traceOf as trace } from './trace/index.js';

provideEngine(parts);

/**
 * A calculation of your own: what it reads and makes, and the footprintjs flowchart that does it. A malformed one throws
 * an `AnalysisDefError` that lists every problem. The chart is built once, and each run gets an executor of its own.
 */
export const defineAnalysis: typeof define = (def) => define(def);

/**
 * Columns fetched across a declared relation: one per relation and fetched column, on the table that is written.
 *
 * ```ts
 * relations: [
 *   { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } },
 *   { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' } },
 * ],
 * analyses: { ends: { builtin: 'bringOver', table: 'edges', from: 'nodes', columns: ['x', 'y'] } },
 * ```
 *
 * lands `source_x`, `source_y`, `target_x` and `target_y` on `edges`.
 */
export const bringOverAnalysis: typeof bringOver = (opts) => bringOver(opts);

/** The rows split into `k` groups of about equal size, from the smallest values of one number column to the largest. Lands the group's number, from 0, as a column. */
export const clusteringAnalysis: typeof clustering = (opts) => clustering(opts);

/** Pearson's r of two number columns, declared as a test: its p-value is the exact t test's, or your own judge's. */
export const correlationAnalysis: typeof correlation = (opts) => correlation(opts);

/** One new number column, computed row by row from an expression such as `price * units`. An expression outside the grammar throws a `FormulaError` here, before anything runs. */
export const formulaAnalysis: typeof formula = (opts) => formula(opts);

/** One row for each value of `by`, with the number of its rows and the mean of `measure`. */
export const groupByAnalysis: typeof groupBy = (opts) => groupBy(opts);

/**
 * A position for every node of a network, landed as the columns `x` and `y`.
 *
 * ```ts
 * analyses: { map: { builtin: 'layout', algo: 'layered', table: 'nodes', edges: 'edges' } }
 * ```
 *
 * A declared relation has to join the two tables. Without one the act does not happen, and the session says which to declare.
 */
export const layoutAnalysis: typeof layout = (opts) => layout(opts);

/** The first rows by one number column, in the order and up to the limit of the plan, as a table with its receipt (`ranking`). */
export const rankAnalysis: typeof rank = (opts) => rank(opts);

/** A straight line fitted through two number columns, for a chart to draw. With fewer than `minPoints` rows there is no line, and the result says so. */
export const regressionAnalysis: typeof regression = (opts) => regression(opts);

/**
 * What a run of footprintjs left, as a session and `why` read it (`RunTrace`). For an analysis with a runner of its own,
 * which returns it as `trace`, and for a flowchart of your own that you ask `why` about. `answerKey` names what the one
 * value of a scalar answer stands under.
 */
export const traceOf: typeof trace = (snapshot, answerKey) => trace(snapshot, answerKey);
