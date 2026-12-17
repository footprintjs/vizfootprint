/**
 * L5 — def (`vizfootprint/agent`, the declarative half) · shared types.
 *
 * A `DashboardDef` is a **Mosaic-spec superset** (D10 / SPEC §7). Mosaic's own
 * spec parser destructures its top level as
 *   `{ meta, config, data = {}, params, plotDefaults = {}, ...root }`
 *   (`node_modules/@uwdata/mosaic-spec/dist/src/parse-spec.js:60`; `SpecNode`
 *    carries `root, meta, config, data, params, plotDefaults` —
 *    `.../ast/SpecNode.d.ts:2-7`).
 * vizfootprint MIRRORS those exact top-level keys (`meta`, `config`, `data`,
 * `params`, `plotDefaults`, plus the `...views` plot tree) as opaque
 * pass-through — vizfootprint renders nothing (SPEC §1 non-goal "No charting
 * library"), so the VL encodings ride untouched — and ADDS the vizfootprint
 * keys below (`actors`, `analyses`, `capabilities`, `fdr`, `agent`,
 * `defaultTable`).
 *
 * R12 firewall (mirrors L0 `parseCause` / L3 `validateAnalysisDef`): every
 * DECLARATIVE field is validated against a strict allowlist and treated as
 * inert data. A hostile string in `meta`/`label`/an analysis `id` is stored and
 * echoed verbatim, NEVER interpreted. The only executable parts are
 * developer-authored functions already firewalled by L3 (`AnalysisDef.build`
 * etc.) and an optional developer-authored `fdr.gamma` sequence — never a
 * model-supplied code string.
 */

export { MAGNITUDE_CHANNELS } from '../encoding/types.js';
export type { Actor } from '../cause/index.js';
export type { ActorMeta } from '../selection/index.js';
export type { Cause } from '../cause/index.js';
export type { ColumnInfo } from '../data/index.js';
export type { Row } from '../data/index.js';
export { DISPATCH_VERBS, DEFAULT_INTENTS } from './declarations/intents.js';
export type { DispatchVerb, IntentClass, IntentDecl } from './declarations/intents.js';
export type { SeriesGrain, DataSourceDef } from './declarations/table.js';
export { ABSENCE_STATES, ABSENCE_PRESENT, ABSENCE_UNKNOWN } from './declarations/absence.js';
export type { AbsenceDecl } from './declarations/absence.js';
export type { ViewEncodingDecl, LayerDecl } from './declarations/encoding.js';
export type { ChannelResolution } from './declarations/axis.js';
export type { CapabilityDecl, FdrDecl, AgentDecl } from './declarations/capability.js';
export type { AnalysisSlot, DashboardDef, RegisteredAnalysis } from './declarations/dashboard.js';
export { RELATION_KINDS } from './declarations/relations.js';
export type { GrainDecl, RelationKind, RelationEnd, RelationDecl, RelationEdge } from './declarations/relations.js';
export type { ViewDecl, FdrStepper, DashboardRuntime, EncodingRuntime } from './declarations/runtime.js';
export type {
  SavedClause,
  SavedSelection,
  RestorableSaved,
  Bookmark,
  RestorableBookmark,
  BookmarkStore,
  CommitIdStore,
  SavedStore,
  RestoreResult,
} from './declarations/saved.js';
