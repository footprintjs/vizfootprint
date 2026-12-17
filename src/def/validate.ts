/**
 * `validateDashboardDef` — the R12 firewall at the def boundary (mirrors L0
 * `parseCause` and L3 `validateAnalysisDef`). Collects every problem; never
 * throws in the caller's control flow, never executes any of the def's
 * functions, never interprets a declarative string.
 *
 * A raw `AnalysisDef` entry is re-run through L3's own `validateAnalysisDef` so
 * the injection corpus L3 already firewalls is enforced here too; an
 * already-built `AnalysisModule` (an L3 built-in) was validated at its own
 * construction and is checked only for shape.
 */

export { DashboardDefError } from './validation/error.js';
export { validateDashboardDef, validateForBuild, parseDashboardDef, dispatchVerbs } from './validation/dashboard.js';
export type { ParsedDashboardDef } from './validation/dashboard.js';
