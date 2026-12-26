/**
 * THE TWELVE CALCULATIONS OF THE LIBRARY, each as the object that a page hands to `{ analyses: […] }`. What a record of one says is in
 * `../def/builtin/kinds/`, and how it is made is in `../def/builtin/factory.ts`.
 */
import { CALCULATIONS } from '../def/builtin/calculations.js';

/** Rows grouped and measured, as a table of their own. */
export const aggregate = CALCULATIONS.aggregate;
/** Columns of the table that a relation points at, written beside the pointer. */
export const bringOver = CALCULATIONS.bringOver;
/** The rows split into groups of about equal size by one number column: the number of its group, for each row. */
export const clustering = CALCULATIONS.clustering;
/** Pearson's r of two number columns, with its p-value. */
export const correlation = CALCULATIONS.correlation;
/** One new column from an expression as data, row by row or over a window of rows. */
export const derive = CALCULATIONS.derive;
/** One new number column from an expression that a person typed, such as `price * units`. */
export const formula = CALCULATIONS.formula;
/** The mean and the count of one number column for each group, in the answer itself. */
export const groupBy = CALCULATIONS.groupBy;
/** Values that the page computed itself, joined to the rows by their key. */
export const keyedColumn = CALCULATIONS.keyedColumn;
/** A place for every node of a network, as two columns. */
export const layout = CALCULATIONS.layout;
/** The first rows by one measure, with what was left out and why. */
export const rank = CALCULATIONS.rank;
/** A straight line fitted through two number columns. */
export const regression = CALCULATIONS.regression;
/** Measures over the rows of another table that point at each row. */
export const rollup = CALCULATIONS.rollup;
