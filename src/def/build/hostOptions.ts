import { broughtFrom, isBuiltinRecord, judgeCalculations, notBroughtWords } from '../builtinAnalyses.js';
import type { DashboardDef } from '../types.js';
import type { BuildDashboardOptions } from './contract.js';
import { judgeAvailableEngines, judgeProviders } from './providers.js';

/** What the page brings beside the definition, judged for both builders before a table is built: its providers, the engines it says it has, and its calculations. */
export function judgeHostOptions(def: DashboardDef, { providers, availableEngines, analyses }: BuildDashboardOptions): string[] {
  const wrongList = judgeCalculations(analyses);
  return [...judgeProviders(def, providers), ...judgeAvailableEngines(availableEngines), ...(wrongList.length > 0 ? wrongList : judgeBrought(def, analyses))];
}

/** One sentence for each record of the definition that names a calculation which the page did not bring. */
function judgeBrought({ analyses = {} }: DashboardDef, list: BuildDashboardOptions['analyses']): string[] {
  const brought = broughtFrom(list);
  return Object.entries(analyses).flatMap(([id, slot]) => (isBuiltinRecord(slot) && !brought.has(slot.builtin) ? [`analyses["${id}"]: ${notBroughtWords(slot.builtin, brought)}`] : []));
}
