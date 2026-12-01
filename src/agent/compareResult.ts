import { compareOutputSchema } from './compareResult/schema.js';

export { checkVizResult } from './compareResult/check.js';
export type { VizCompareToolResult, VizResultCheck, VizResultLimits } from './compareResult/check.js';

/** Opt-in output schemas, keyed by logical tool name. */
export const VIZ_TOOL_OUTPUT_SCHEMAS = Object.freeze({ compare: compareOutputSchema });
