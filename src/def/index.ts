/**
 * vizfootprint/def (L5, the declarative half) — `buildDashboard(def)` and the
 * `DashboardDef` schema (a Mosaic-spec superset, D10). Validated by an R12
 * firewall; offline, no API key.
 */

export { yTargetOwner, type YTarget } from './yTarget.js';
export { buildDashboard, buildDashboardAsync } from './buildDashboard.js';
export type { WasmLimits } from './wasmLimits.js';
// parse, build, open — or say why not: the one door from a definition to a session, below the React packages
export { openSession, buildRefusals } from './openSession.js';
export type { OpenSessionOptions, OpenedSession } from './openSession.js';
export { isFacetDecl, MAX_FACETS, type FacetDecl } from './facet.js';
// One date-order witness for folded axes and original row dates on an own-extent chart.
export { dateOrderConflictOf } from '../encoding/temporal.js';
export type { DateOrderConflict } from '../encoding/dateOrder.js';
export type { Dashboard, BuildDashboardOptions, BuildDashboardAsyncOptions, RefreshOptions, RefreshOutcome, RefreshResult, RefreshRecord } from './buildDashboard.js';
export { validateDashboardDef, parseDashboardDef, DashboardDefError, dispatchVerbs } from './validate.js';
export { DASHBOARD_LAYOUT } from './dashboardLayout.js';
// WHAT THIS BUILD CAN DO, read off the build — the feature card a gallery filters
// on, so a demo's tags can never drift from the demo. See ./README.md.
export { defFeatures } from './features.js';
export type { DashboardFeatures, TableFeature, ViewFeature, LayerFeature, LinkFeature, RelationFeature, AnalysisFeature, EncodingRulesFeature, FdrFeature } from './features.js';
export type { ParsedDashboardDef } from './validate.js';
// An analysis named as DATA — the third form of `AnalysisSlot`, and the key
// that makes a whole def JSON-serialisable. See ./README.md.
export { BUILTIN_ANALYSES, BuiltinAnalysisError, isBuiltinRecord, validateBuiltinAnalysis } from './builtinAnalyses.js';
export { buildBuiltinAnalysis } from './builtin/readyMade.js';
// A kind of calculation that a page brings of its own, beside those: what it hands in, and what makes a record of it (./builtin/brought/README.md). Experimental.
export { analysisRecord } from './builtinAnalyses.js';
export type { BringsAnalyses, CalculationKind, CalculationRecord, ColumnsRead, HistoryWords, OptionsTaken, OptionType, TableCut } from './builtinAnalyses.js';
// Which tables the declared ACTS land, read off the declaration — the one owner
// every door that judges a table name reads (./README.md, "Layers", law 2).
export { mintedColumnNames, mintedTables } from './builtinAnalyses.js';
export type { MintedTable } from './builtinAnalyses.js';
// …and the OTHER door: which DECLARED table an act FILLS, read off the same
// declaration, with the sentence a read of one gets before the act runs
// (./actFilled.ts; ./README.md, "Two doors for a computed table").
export { unfilledTableRefusal } from './actFilled.js';
export { actFilledTables, tableFilledBy } from './filledBy.js';
export type { BuiltinAnalysisDecl, BuiltinAnalysisName, GroupByDecl, CorrelationDecl, RegressionDecl, ClusteringDecl, FormulaDecl, LayoutDecl, BringOverDecl, DeriveDecl, AggregateDecl, RankDecl, KeyedColumnDecl, RollupDecl, BuiltinAnalysisContext } from './builtinAnalyses.js';
// A receipt: how a declaration's values were made, carried with it, judged as data and bounded at the door, never interpreted.
export { judgeReceipt, RECEIPT_MAX_BYTES, RECEIPT_MAX_DEPTH } from './receipt.js';
export type { Receipt, ReceiptValue } from './receipt.js';
// What a keyed column's record holds, and the join counts its act answers with.
export { UNMATCHED_NAMED } from '../derive/index.js';
export type { KeyedColumnOutput, KeyedJoin, KeyedKey, KeyedPair, KeyedValue } from '../derive/index.js';
// The DECLARATION a `derive` record carries, from the barrel that owns the
// record. WHY here and not a subpath of its own: the grammar is consumed as ONE
// act, never op by op, so what a def author has to be able to NAME is the tree
// a record holds — and that is a fact about the record, not a second API.
// …and, beside it, the vocabulary a MEASURE is written in — the ops that fold
// rows, read off the op table itself so a screen offering them can never offer
// one this grammar does not have.
export { OPS_VERSION, REDUCER_OPS } from '../derive/index.js';
export type { Calendar, ColExpr, DeriveKind, DerivedColumnDecl, Expr, LitExpr, Literal, Measure, OpExpr, OpName, Over } from '../derive/index.js';
export {
  DISPATCH_VERBS,
  DEFAULT_INTENTS,
  ABSENCE_STATES,
  ABSENCE_PRESENT,
  ABSENCE_UNKNOWN,
  MAGNITUDE_CHANNELS,
  RELATION_KINDS,
} from './types.js';
// the channels that ARE an axis — the two a zero guide can be drawn across (law 12)
export { POSITIONAL_CHANNELS } from '../encoding/index.js';
// Relations between tables — validated in `./relations.ts`, laws in ./README.md ("Relations").
export { validateRelations, relationEdgeId, joinsTables, relationsFrom, judgeAnalysisReads, neighbourhoodEndpoints, declaredEnds } from './relations.js';
export type { DeclaredEnds } from './relations.js';
// Layers — a view over more than one table; `viewId~layerId` is the address an act on a layer lands under,
// and `./layerAddress.ts` is the ONE owner of the marker (laws in ./README.md "Layers").
export { LAYER_MARKER, layerAddress, splitLayerAddress, holdsLayerMarker } from './layerAddress.js';
export type { LayerAddressParts } from './layerAddress.js';
// A view that draws a declared resource as an image: its declaration and the one owner of its laws (./pictures.ts).
export { PICTURE_TYPES, pictureProblems, pictureFormatRefusal, pictureSelectionRefusal } from './pictures.js';
export type { PictureDecl, PictureType } from './pictures.js';
// Notes on a chart — words on the frame's own axes, declared as data — and the one owner of their shape (./notes.ts).
export { MAX_NOTES, NOTE_KINDS, noteListProblems, noteProblems, noteWords } from './notes.js';
export type { NoteDecl, NoteValue, NotePoint, TextNote, ArrowNote, RegionNote } from './notes.js';
// The one quote a sentence prints a caller's text with (../name/quote.ts) — so a renderer's refusal quotes a name as the def door does.
export { quote } from '../name/quote.js';
// The one isolate words set among other words take (../name/isolate.ts) — so a renderer that joins titles keeps each one's direction to itself.
export { isolate } from '../name/isolate.js';
// The one reader of what a date is (../derive/dates.ts): an ISO date that exists, or null — so a chart asked to place `2024-02-30` refuses it as the derive grammar does, instead of placing 1 March.
export { epochDayOf } from '../derive/index.js';
// The one reader of a date cell's moment (../data/rangeEnd.ts): the rule a range compares by, so a chart places, counts and selects a date by one reading in every zone.
export { momentOf } from '../data/rangeEnd.js';
// The one reading of a row id (../data/rowId.ts): the text a cell names a row by, or undefined — so a chart's locate port and the pointer name a row as the hover and the session do.
export { rowIdText } from '../data/rowId.js';
export { validateLayers, validateFrame, layerSurfaceOf, layerSurfacesOf, AXIS_KEYS } from './layers.js';
export type { LayerSurface } from './layers.js';
// The long-form series contract (F3): `{t, entity, metric, value}` in, rows +
// declared encodings out — no bespoke chart API. See `./series.ts`.
export {
  seriesToRows,
  seriesDataSource,
  seriesEncodingDecl,
  seriesCaption,
  SERIES_FIELDS,
  SERIES_CHART_KIND,
  SERIES_CHANNELS,
  SERIES_ENCODINGS,
} from './series.js';
export type { SeriesPoint, SeriesSource, SeriesToRowsOptions } from './series.js';
export type {
  DashboardDef,
  DataSourceDef,
  SeriesGrain,
  AbsenceDecl,
  CapabilityDecl,
  ViewEncodingDecl,
  LayerDecl,
  // the frame: per channel, how its scale is resolved across a view's layers
  ChannelResolution,
  FdrDecl,
  AgentDecl,
  IntentDecl,
  IntentClass,
  AnalysisSlot,
  DispatchVerb,
  DashboardRuntime,
  EncodingRuntime,
  RegisteredAnalysis,
  ViewDecl, GrainDecl,
  RelationEnd, RelationDecl, RelationEdge, RelationKind, EdgeEnd,
  FdrStepper,
} from './types.js';

// Layer 4 — the link graph (owned by src/links; re-exported here beside the def that declares it).
export { EMISSION_KINDS, ENCODING_KIND, LINK_KINDS, LINK_RESPONSES, ENCODING_RESPONSES, responsesFor, LINK_ON_CLEAR, LINK_DEFAULTS, edgeId, impliedKinds, voiceOf, materializeLinks, defaultChannelPairs, applyLinkOverrides, edgesInto, edgesFrom, validateLinks, linksToMermaid } from '../links/index.js';
export type { EmissionKind, LinkKind, ChannelPair, LinkResponse, LinkOnClear, LinkDefault, FieldMapping, LinkDecl, LinkEdge, LinkView, LinkGraph } from '../links/index.js';


// The encoding plane (owned by src/encoding; re-exported here beside the def that declares its rule set).
export {
  CATEGORY_CHANNELS,
  CHANNEL_CLASSES,
  RULE_KINDS,
  RULE_SCOPES,
  COLUMN_ROLES,
  COLUMN_SCALES,
  COLUMN_BETTER,
  COLUMN_ORIGINS,
  DEFAULT_CHANNEL_REQUIREMENTS,
  CHART_REQUIREMENTS,
  KINDS_NOT_PROPOSED,
  requirementFor,
  chartKindsOf,
  channelsOf,
  SENTENCES,
  resolveFacets,
  BUILTIN_RULES,
  validateBindings,
  refuses,
  fitsFor,
  whatFits,
  acceptsOf,
  RANKING_POLICY,
  CHANNEL_NAMES,
  DEFAULT_RANKING_REASON,
  COVERAGE_SENTENCES,
  READING_SENTENCES,
  columnTitle,
  titleIsDeclared,
  amountText,
  numberText,
  unitSign,
  withUnit,
  SPARSE_SHARE,
  DISTINCT_SHARE,
  DISTINCT_AT_LEAST,
  coverageOf,
  placeIn,
  policyRecommender,
  proposeCharts,
  proposableKinds,
  OFFER_SENTENCES,
  PROPOSAL_LIMIT,
  PROPOSAL_CANDIDATES,
  PROPOSAL_BINDINGS,
  lintEncodings,
  pageBindings,
  formatProblem,
  describeRules,
  discreteCoercer,
  BUILTIN_COERCERS,
  // the reading rule (matrix or node-link) rides the same door as the offer that
  // consumes it — a consumer reading `ChartProposals.reading` needs the rules
  // and the thresholds beside it, or it re-derives them
  GRAPH_READING_RULES,
  DEFAULT_GRAPH_READING,
  CHART_KIND_FOR_READING,
  DENSE_AT,
  BIG_AT,
  densityOf,
  graphReadingFor,
  // THE FRAME's fold — beside the `ChannelResolution` the def declares, because a
  // consumer that reads the declaration is the one that has to fold it (a host
  // filling `RenderState.frame` reads both from this one door)
  frameDomains,
  // what a group value is, and the list the fold makes of a `group` channel: the charts that draw groups read the same owner
  GROUP_CHANNEL,
  groupList,
  groupValueOf,
  frameLint,
  frameScaleOf,
  resolutionFor,
  zeroPolicyFor,
  // law 9's own two: which marks may take a scale of their own here, and the words for one that may not
  mayTakeFirstScale,
  firstScaleTakenRefusal,
  // law 12's own four: which marks draw a zero guide and where, the words for one that does not, the
  // logarithm's own words for a zero it has none of, and the closed-interval test the CHART asks
  drawsZeroGuide,
  zeroGuideKindRefusal,
  logOnExtentRefusal,
  // a count: the three laws the definition door and the renderer both ask, each with one sentence
  COUNT_MARKS,
  boundsFitACount,
  countBoundsRefusal,
  histogramCountLogRefusal,
  countOffAxisRefusal,
  // what a shared channel's column is, folded or not (`UnfoldedDomain`)
  scaleKindOf,
  // a logarithm, bounds or `zero` on a column that is not a number: one sentence for both doors
  needsANumberRefusal,
  noZeroOnALogAxis,
  zeroOnAxis,
  // law 13's own two: does this mark draw an interval brush on an x of this scale kind, and the words for one that does not
  drawsIntervalBrush,
  intervalGestureRefusal,
  // …and law 13 AT THE VALUE: whether a clause a gesture DELIVERED can address the axis it names, and
  // the words for one that cannot. The door above judges a declaration and a declaration carries no
  // values, so this pair is asked where the clause is — the conformance kit (`declared-delivered`)
  intervalAddresses,
  unaddressableIntervalRefusal,
  // …and the POINT/MATCH half of it: one fan-out over the three single-column kinds with the evidence
  // riding back, one sentence for all three, and the per-value predicate under both
  valueAddresses,
  unaddressableClause,
  unaddressableValueRefusal,
  FRAME_LAYER_LINT,
  ZERO_ANCHORED_KINDS,
} from '../encoding/index.js';
export type {
  ChannelClass,
  ChannelRequirement,
  ChannelRequirements,
  RuleScope,
  NeverOnRule,
  NeverTogetherRule,
  OnlyWithRule,
  BusinessRule,
  EncodingPolicy,
  EncodingRules,
  EncodingProblem,
  Coercer,
  Explainer,
  Fit,
  Recommender,
  RankContext,
  EncodingPorts,
  EncodingSurface,
  Bindings,
  ColumnDecl,
  FitColumn,
  WhatFitsInput,
  RankingRule,
  Placement,
  Coverage,
  TitledColumn,
  ChartProposal,
  ChartProposals,
  ProposalKind,
  ProposeChartsInput,
  RuleLine,
  GraphFact,
  GraphQuestion,
  GraphReading,
  GraphReadingKind,
  GraphReadingRule,
  AddressedClauseKind,
  ChannelValues,
  EffectiveResolution,
  FrameLayer,
  ResolvedChannel,
  GroupValue,
  ResolvedDomain,
  UnfoldedDomain,
} from '../encoding/index.js';

// The data-source layer (owned by src/source; the file carrier is its own module, src/source/file.ts).
export { SOURCE_FORMATS, SOURCE_VIAS, SOURCE_ARRIVALS, SOURCE_REFUSALS, CAPABILITY_REFUSALS, SourceRefusal, isSourceRefusal, isUnchanged, deltaByKey, decodeRows, inlineSource, inlineVersion, openSource } from '../source/index.js';
export type { SourceFormat, SourceVia, SourceArrival, SourceRefusalReason, SourceUnchanged, RefreshDelta, SourceDecl, SourceCapabilities, SnapshotOptions, SourceSnapshot, SourceHandle, SourceAdapter, SourceInfo, SourceRejection } from '../source/index.js';
// The one content name, beside `inlineVersion` (owned by src/name, a leaf and not a door; see its README).
export { contentName, contentNameOfText, contentNameOfBytes, contentNameFold, canonicalText } from '../name/index.js';
export type { ContentKind, ContentNameFold } from '../name/index.js';
export type { RestorableSaved, RestorableBookmark, RestoreResult, SavedClause, SavedSelection, SavedStore, Bookmark, BookmarkStore, CommitIdStore } from './types.js';

// The builtin online-FDR stepper (owned by `../fdr`, which is a barrel and not a
// door). It belongs HERE because this is the DECLARING half: `FdrDecl` above is
// the declaration, `FdrStepper` is the contract it names, and this is the
// implementation that satisfies it — you choose a stepper when you declare a
// dashboard. Observing what it produced (`FdrStep`) is `../session`'s half. See
// PACKAGING.md, Law 1.
//
// Its sibling `createAlphaInvesting` and the option/state types stay unexported:
// Law 2 — a symbol earns a barrel when an importer asks, and none has.
export { createLordPlusPlus } from '../fdr/index.js';
