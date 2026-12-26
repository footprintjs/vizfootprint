/**
 * vizfootprint/agent (L5) — the agent-driving surface. The three-beat grammar,
 * shared with hcifootprint (`buildNavigationGraph → createSession →
 * serveToAgent`): **declare → connect → serve**.
 *
 *   buildDashboard(def)          → Dashboard          // declare (offline, no API key)
 *     .createSession(opts?)      → InteractionSession  // connect (one live session)
 *   vizAsTools(session)          → VizToolsPort         // serve (fixed Mode B tools)
 *
 * The MCP server (`mcpServer`) lives behind the `vizfootprint/mcp` subpath
 * (`../mcp`) — the ONLY place the optional `@modelcontextprotocol/sdk` peer is
 * imported — so this entry stays SDK-free.
 */

export type { VizToolNameStyle } from './toolNames.js';
export { openWalkSelectionReader } from './walkSelection/reader.js';
export type { PreparedWalkSelection, WalkSelectionOptions } from './walkSelection/reader.js';
export type { WalkSelectionAsk, WalkSelectionGrant } from './walkSelection/authority.js';
export { openPointApproval } from './pointApproval/owner.js';
export type { PointApprovalAsk, PointAppendReceipt, PointWriteGrant, PointAuditGrant } from './pointApproval/owner.js';
export type { VizDescriptorOptions } from './vizAsTools.js';
export { vizAsTools, vizToolDescriptors, vizToolNames, HIDDEN_NOT_ERASED } from './vizAsTools.js';
export { checkVizResult, VIZ_TOOL_OUTPUT_SCHEMAS } from './compareResult.js';
export type { VizCompareToolResult, VizResultCheck, VizResultLimits } from './compareResult.js';
export type {
  VizTool,
  VizToolResult,
  VizToolsPort,
  VizPrepare,
  VizPrepared,
  VizLandOptions,
  VizDeclineOptions,
  VizHeldRefusal,
  VizToolCallContext,
  VizToolsOptions,
  // the ACTS, typed: what a consumer reads a field off instead of guessing at a bag
  VizDispatchResult,
  VizDispatchOk,
  VizDispatchRefusal,
  VizAnalysisResult,
  VizServedAnalysisResult,
  VizServedDispatchResult,
  VizProposeChartResult,
  VizPortRefusal,
} from './vizAsTools.js';
export type { OverviewReadGrant, VizLooksAt, VizShowing } from './port.js';
export { GESTURE_TOOLS, ROWS_LIMIT, ROWS_DEFAULT_LIMIT, ROWS_CELL_CHARACTERS } from './gestures/menu.js';
export type { VizGestureTool } from './gestures/menu.js';
export type { VizGestureRefusal, VizGestureRefusalReason, NearestTable } from './gestures/names.js';
export { ATTENTION_READ_LIMIT, ATTENTION_IDS_LISTED, ATTENTION_ID_CHARACTERS } from './attention/read.js';
export type { VizAttention, VizAttentionHover, VizAttentionReader, VizAttentionUnread } from './attention/read.js';
export { NOTE_REFS_LIMIT } from './note/words.js';
export { noteFromMarkers } from './note/markers.js';
export type { MarkedNote, StepCommits, UnlinkedMarker } from './note/markers.js';
export type { VizNoteOptions, VizNoteRefusal } from './note/route.js';
export type { SelectionHistoryGrant } from '../session/selectionHistoryReader.js';
export type { SelectionHistoryTool } from './selectionChanges.js';
export { whatLanded } from './landed.js';
export { readLandOptions } from './prepared.js';
export type { CompactAnalysisOptions, CompactAnalysisProjection, CompactAnalysisOutput, VizCompactAnalysisResult,
  AnalysisOutputDescriptor, AnalysisRetrievalReference } from './compactAnalysis.js';
export type { VizLanded } from './landed.js';

// ── clause 5: the reader's control over how much of the answer they get ────────
// The parts table is POLICY AS DATA (a host may read or replace it); the two
// reason vocabularies and the apply door are what make a narrowed answer
// readable and a delta checkable rather than trusted.
export { SURFACE_PARTS, SURFACE_PART_NAMES, PART_SCOPES, PART_STABILITIES, CACHE_CLASSES, cacheClassOf } from './surfaceParts.js';
export type { SurfacePart, PartScope, PartStability, CacheClass } from './surfaceParts.js';
export { applySurfaceDelta, isListDelta, ENVELOPE_KEYS } from './narrow.js';
export type { Omission, OmissionReason, SinceDisclosure, OverviewPositionDisclosure, ListDelta, ApplyResult } from './narrow.js';
export type { AnswerBasis } from './basis.js';

// Re-export the declare + connect halves so `vizfootprint/agent` is the one L5 entry.
export { analysisRecord, buildDashboard, openSession, validateDashboardDef, parseDashboardDef, DashboardDefError, DISPATCH_VERBS, DEFAULT_INTENTS, dispatchVerbs } from '../def/index.js';
export type {
  Dashboard,
  BuildDashboardOptions,
  OpenSessionOptions,
  OpenedSession,
  DashboardDef,
  DataSourceDef,
  // the edges between tables — a column pointing at another table's declared key; `RelationEdge` is one as the runtime holds it, `kind` written out
  RelationDecl,
  RelationEdge,
  RelationEnd,
  CapabilityDecl,
  // the emission kinds a view may declare — the ONE spelling behind both `CapabilityDecl.encodings` and `AdapterCapabilities.encodings`
  EmissionKind,
  ViewEncodingDecl,
  // one layer of a view over more than one table — `table` required; an act on it lands under `viewId~layerId`
  LayerDecl,
  FdrDecl,
  AgentDecl,
  IntentDecl,
  IntentClass,
  AnalysisSlot,
  // an analysis named as data — what lets a whole def be JSON
  BuiltinAnalysisDecl,
  // …and a kind of it that the page brings itself (`BuildDashboardOptions.analyses`)
  CalculationKind,
  CalculationRecord,
  ParsedDashboardDef,
  DispatchVerb,
} from '../def/index.js';

export { createInteractionSession, GapLedger } from '../session/index.js';
export type {
  InteractionSession,
  DispatchAction,
  DispatchResult,
  FilterRange,
  AnalysisCommit,
  BookmarkView,
  BranchInfo,
  TimeState,
  NotJudged,
  SeekResult,
  GapRow,
  GapCode,
  GapOp,
  ViewAdapter,
  AdapterCapabilities,
  SessionOptions,
  DeclareAnalysisOptions,
  Overview,
  ViewInfo,
  LayerInfo,
  SelectionInfo,
  ReachedView,
  AnalysisReadiness,
  FdrSummary,
  ColumnFacet,
  // BR-1 named paths + TL-1 the trail lifecycle
  PathInfo,
  PathsListOptions,
  PathsState,
  ArchivePathResult,
  RestorePathResult,
  DiscardResult,
  AdoptStep,
  AdoptPathResult,
  WhyTarget,
  WhyResult,
  CrossTierSlice,
  CrossTierMiss,
  DroppedRef,
  WhyTargetMiss,
  TierCommit,
  AgentEventFrame,
  // RP-3 agent-authored charts
  ProposeChartInput,
  ProposeChartResult,
  ChartHypothesis,
  ChartView,
  ChartInfo,
} from '../session/index.js';

export { openRecentActs } from './recentActs.js';
export type { PreparedRecentActs, RecentActsRoute, RecentCut, RecentRowGrant } from './recentActs.js';
