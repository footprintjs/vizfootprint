import type { Calculation } from '../def/builtin/calculations.js';
import { aggregate, bringOver, clustering, correlation, derive, formula, groupBy, keyedColumn, layout, rank, regression, rollup } from './twelve/index.js';

/**
 * All twelve, for a page that cannot know which ones it will meet: one that opens whatever definition or session a person hands
 * it, or lets a person or an assistant calculate freely. Naming the ones you use makes a smaller download.
 */
export const allCalculations: readonly Calculation[] = /* @__PURE__ */ Object.freeze([aggregate, bringOver, clustering, correlation, derive, formula, groupBy, keyedColumn, layout, rank, regression, rollup]);
