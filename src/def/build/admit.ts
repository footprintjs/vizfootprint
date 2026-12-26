import { kindsFrom, type Kinds } from '../builtinAnalyses.js';
import type { DashboardDef } from '../types.js';
import { DashboardDefError, validateForBuild } from '../validate.js';
import type { BuildDashboardOptions } from './contract.js';
import { judgeAvailableEngines, judgeProviders } from './providers.js';

/**
 * What a build is judged on before a table is built, for both builders: the kinds of calculation that the page brought, the definition
 * under them, and then the page's own providers and engines. Throws at the first of the three that has a problem, with all of its
 * sentences. The answer is the kinds that a record may name on this dashboard.
 */
export function admit(def: DashboardDef, { analyses, providers, availableEngines }: BuildDashboardOptions): Kinds {
  const brought: string[] = [];
  const kinds = kindsFrom(analyses, brought);
  refuse(brought);
  refuse(validateForBuild(def, kinds));
  refuse([...judgeProviders(def, providers), ...judgeAvailableEngines(availableEngines)]);
  return kinds;
}

function refuse(problems: readonly string[]): void {
  if (problems.length > 0) throw new DashboardDefError(problems);
}
