// Implementation and design notes in declarations/README.md.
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
export { EDGE_ENDS, RELATION_KINDS } from './declarations/relations.js';
export type { GrainDecl, EdgeEnd, RelationKind, RelationEnd, RelationDecl, RelationEdge } from './declarations/relations.js';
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
