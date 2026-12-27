import type { BuiltinAnalysisName } from '../def/builtin/names.js';

/**
 * Which calculations of the library did this session's page bring along, read synchronously for the agent port's menu, as
 * `./declaredDirection.ts` is and for the same reason.
 */
export const calculationsBrought = Symbol('calculations brought');

export interface CalculationsOwner {
  /** A dashboard has what its page brought when it was built, so the answer never changes. */
  [calculationsBrought](): readonly BuiltinAnalysisName[];
}
