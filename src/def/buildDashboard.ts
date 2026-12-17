/**
 * `buildDashboard(def)` — the offline, no-API-key entry to the L5 surface
 * (SPEC §7). Validates the def (R12 firewall), resolves each data table's
 * engine (D24), promotes each declared analysis (L3), and returns a
 * {@link Dashboard} whose `createSession()` wires ALL layers into one live
 * {@link InteractionSession}.
 *
 * Engine routing (D24): the def's `data[table].engine` key is routed to the
 * three D24 engines behind the data seam — `memory` (in-JS predicates),
 * `wasm` (optional DuckDB), `server` (typed stub), and `auto` (resolved by
 * `chooseEngine` within the available engines). The INVARIANT (engine choice never
 * changes commit semantics) is inherited from `src/data`: the session speaks
 * only typed clauses, which every engine evaluates identically.
 */

export type { RefreshOutcome, ResourceRefreshOutcome, RefreshOptions, RefreshResult, RefreshRecord } from './refresh.js';
export type { Dashboard, BuildDashboardAsyncOptions, BuildDashboardOptions } from './build/contract.js';
export { buildDashboard } from './build/inline.js';
export { buildDashboardAsync } from './build/sources.js';
export { notReloadableMessage } from './build/journal.js';
