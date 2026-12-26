import { judgeCalculations } from '../builtinAnalyses.js';
import type { DashboardDef } from '../types.js';
import type { BuildDashboardOptions } from './contract.js';
import { judgeAvailableEngines, judgeProviders } from './providers.js';

/** What the page brings beside the definition, judged for both builders before a table is built: its providers, the engines it says it has, and its calculations. */
export function judgeHostOptions(def: DashboardDef, { providers, availableEngines, analyses }: BuildDashboardOptions): string[] {
  return [...judgeProviders(def, providers), ...judgeAvailableEngines(availableEngines), ...judgeCalculations(analyses)];
}
