import { broughtFrom, judgeCalculations, type Calculation } from '../../../def/builtin/calculations.js';

/**
 * Why a dashboard join cannot open with the calculations that its host brings, or undefined when it can. The table that is
 * joined is grouped by `groupBy` (`../joinProfile.ts`), so without it the join would open, and only its last step would fail.
 */
export function calculationsRefusal(analyses: readonly Calculation[] | undefined): string | undefined {
  const [wrong] = judgeCalculations(analyses);
  if (wrong) return `This dashboard join cannot use what its host brings: ${wrong}.`;
  return broughtFrom(analyses).has('groupBy') ? undefined
    : 'A dashboard join groups the table it adds, and its host did not bring that calculation. ' +
      'Import { groupBy } from "vizfootprint/calculations" and name it on the host: { analyses: [groupBy] }.';
}
