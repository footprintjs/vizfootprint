/** The acts of the derive grammar. What they are and why: `./README.md`. `./rollup` has a front door of its own. */
export { aggregateAnalysis } from './aggregate.js';
export { deriveAnalysis } from './analysis.js';
export { keyedColumnAnalysis, UNMATCHED_NAMED } from './keyed.js';
export type { KeyedColumnOutput, KeyedJoin } from './keyed.js';
