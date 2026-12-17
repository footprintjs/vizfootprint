/**
 * vizfootprint/ui — the designed, reusable component library for vizfootprint.
 *
 * Layered, each module consumable alone:
 *   • theme/    — the typed design tokens, the shipped themes and `<VizTheme>`
 *                 (CSS variables on the outermost theme root).
 *   • adapter/  — `createSessionView`, the framework-light store every
 *                 component reads (over a live session OR a polled endpoint).
 *   • contract/ — the versioned, framework-agnostic RENDERER CONTRACT:
 *                 mount handshake + capabilities, RenderState with the
 *                 clause-addressable selection, the four outbound verbs,
 *                 `bindRenderer` guards, reference renderers, conformance kit.
 *   • primitives/ — the chart-building tier the first-party charts are BUILT
 *                 FROM (`<ChartFrame>`, scales, `<AxisLabel>`, the brush +
 *                 point-select gestures, selection consumption) — compose a
 *                 chart from these and it is born contract-conformant.
 *   • layout/   — `<VizCockpit>` shell + `<VizModal>` + `<VizPanel>`/`<VizCard>`.
 *   • charts/   — `<VizScatter>`, `<VizBar>`, `<VizLine>`, `<VizMap>`,
 *                 `<VizHistogram>`, `<EncodingPicker>` (axis affordance).
 *   • time/     — `<TimeTravelBar>` (seek left, what applies now right) + `<BranchMap>`.
 *   • branches/ — `<BranchPill>`, `<PathsModal>`, `<CompareModal>`, `<ForkToast>`
 *                 (the NAMED-paths family over the adapter's BR-1 actions).
 *   • panels/   — `<CommitLog>`, `<FdrLedger>`, `<GapsPanel>`, `<ReadinessPanel>`.
 *   • sheet/    — `<Sheet>`, a read-only virtualized grid over a data
 *                 session, with its `SheetData` port and two adapters.
 *   • workbook/ — `<Workbook>`, the data layer's two tabs (Sources, Sheet).
 *   • onScreen/ — `seenAt(element, point)`: can an element be seen there
 *                 (the page's question, beside the charts' locate port).
 *
 * The stylesheet ships separately: `import 'vizfootprint/ui/styles.css'`.
 */

export {
  TOKEN_VARS, FOLLOWING_TOKENS, tokensToCSSVars, mergeTokens, type ThemeTokens,
  type CompleteThemeTokens, type ThemeVars, type TokenGroup, slateLight, slateDark, accessibleLight,
  accessibleDark, themePresets, type ThemePresetName, accentColors, type AccentRole, type ThemeMode,
  VizTheme, type VizThemeProps,
} from './theme/index.js';
export {
  createSessionView, sessionSource, pollingSource, mapPollState, mapSaved, summarizeAdopt,
  LAYOUT_DASHBOARD_VIEW_ID, type SessionView, type DescribeOutcome, type ApplySavedOutcome,
  type SessionViewSource, type SessionSourceInput, type PollSourceInput, type PollEndpoints,
  type SessionViewOptions, type SessionLike, type RawPollState, type RawPollPaths, type RawPath,
  type RawAdoptResult, type RawChart, type LinkEdit, aggregateIntent, mapCompareResult, entryLabel,
  entryDetail, type RawCompareResult, useSessionView, layerRowsFor, type LayerRowsSessionLike,
  type LayerRowsWindow, frameFor, viewFrameFor, FRAME_ROW_LIMIT, type FrameSessionLike,
  type FrameLayerRef, type FrameColumn, type FrameRequest, type ViewFrameRequest, lineScaleGroup,
  type LineScaleGroup, type LineScaleCut, type LineScaleMember, type LineScaleGroupResult, pathToRoot,
  activePath, stepBackTarget, stepForwardTarget, layoutBranches, type StepNode, type BranchLayout,
  type LaidOutNode, type LaidOutEdge, HONESTY_LINE, HIDDEN_NOT_ERASED, emptyState, emptyPaths,
  defaultLayout, parseLayout, type ClearedView, type AdoptSummaryView, type SessionViewState,
  type CommitView, type ViewView, type ViewSilenceView, type LayoutNote, type LayerView,
  type ColumnView, type SelectionView, type NarrowedAtView, type TravelledAtView,
  type RelationEndView, type ReachedViewView, type NotJudgedView, type NotJudgedReport,
  type BranchView, type PathView, type PathEventView, type PathsView, type CompareView,
  type CompareSideView, type CompareEntryView, type CompareChangeView, type BookmarkView,
  type LedgerView, type LedgerStep, type GapView, type ReadinessView, type ViewEncoding,
  type ChartCellView, type LayoutPreset, type LayoutView, type LayoutChange, type Actor,
  type SavedSelectionView, type SavedClauseView, type LinkGraphView, type LinkNodeView,
  type LinkEdgeView, type DeclinedEdgeView, type FitView, type RuleLineView,
  type EffectiveEncodingView, type ProseStatusView, type ProseRefView, type ClaimCheckView,
  type ProposalView, type DashboardWordsView, type NoteView, type NotebookNote, type NoteWordsView,
  type AggregatePick, type MeasurePick, type TableView, type SourceInfoView, type RefreshRecordView,
  type RefreshOutcomeView, type RefreshDeltaView, createViewLocators, useViewInteractions,
  type ViewInteractionOptions,
} from './adapter/index.js';
export {
  RENDERER_PROTOCOL_VERSION, protocolMajor, speaksSameMajor, isEmissionKind, type ChartEmission,
  type EmissionKind, type RendererCapabilities, type NavigateViewState, type RendererCallbacks,
  type RendererArrangement, type HostHandshake, type RenderResource, type RendererHello,
  type RenderRow, type RenderEncodings, type RenderLayer, type ResolvedChannel, type TitledColumn,
  type SelectionClauseView, type RenderSelection, type RenderState, type MountedRenderer,
  type Renderer, type ContractGapKind, type ContractGap, LAYER_MARKER, layerAddress,
  splitLayerAddress, holdsLayerMarker, type LayerAddressParts, clausePredicate, emptySelection,
  selectionForView, filtersHere, keepPredicate, selfSelectedValue, selfSelectedInterval,
  selfSelectedSet, selfSelectedCell, selfSelectedNeighbourhood, isWalk, brightPredicate,
  navigateDomain, type SelfSelectedCell, type SelfSelectedSet, type SelfSelectedNeighbourhood,
  locatePort, noPlace, questionWords, NO_PLACE_REASONS, type LocateChannel, type LocatePort,
  type LocateQuestion, type LocateValue, type Locator, type MarkName, type NoPlaceReason, type Place,
  type Revealer, type ScreenBox, type ScreenPoint, barMarks, barRows, histogramMarks, histogramRows,
  pointMarks, lineMarks, tableMarks, undrawnWords, type AxisTakes, type BarMarksInput,
  type HistogramMarksInput, type LineMarksInput, type MarksInput, type PreparedMarks, type TableMark,
  type UndrawnReason, type UndrawnRows, type UndrawnWordsOptions, bindRenderer, type BindOptions,
  type BindResult, type BoundRenderer, type NavigateOutcome, type UpdateOutcome,
  type BringIntoViewOutcome, type LayerBindings, reactRenderer, scatterRenderer, lineRenderer,
  barRenderer, mapRenderer, tableRenderer, histogramRenderer, heatmapRenderer, boxPlotRenderer,
  networkRenderer, layeredRenderer, twoScalesSentence, NETWORK_NODE_CEILING, NETWORK_EDGE_CEILING,
  type ReactRendererSpec, type ScatterRendererOptions, type LineRendererOptions,
  type BarRendererOptions, type MapRendererOptions, type TableRendererOptions,
  type HistogramRendererOptions, type HeatmapRendererOptions, type BoxPlotRendererOptions,
  type NetworkRendererOptions, type LayeredRendererOptions, type LayeredLayerSpec,
  defaultLayerAdapters, createErrorBarsAdapter, errorBarLayer, type LayerAdapter, type LayerFacts,
  type LayerCheck, type LayerContext, type LayerMount, type LayerSummary, type LayerRefusals,
  type LayerKeyDraw, type ColumnScale, type ExtentMark, type MarkDraw, type FrameSeriesKey,
  imageRenderer, type ImageRendererOptions, runConformance, type ConformancePlan,
  type ConformanceLayersPlan, type ConformanceReport, type ConformanceStep, type ConformanceStepName,
  checkLayerAdapter, type LayerConformanceCase, type LayerConformanceReport,
  type LayerConformanceStep, type LayerConformanceStepName,
} from './contract/index.js';
export {
  ChartFrame, type ChartFrameProps, type ChartSize, linearScale, extent, ticks, epochOf, dayOf,
  rampStep, SEQ_RAMP_STEPS, EMPTY_FILL, bandOrder, bandWidth, bandStart, bandCentre, domainOr,
  countSpan, pointerValue, slotsCovered, noSlotsCoveredNote, valuesCovered, noValuesCoveredNote,
  slotAt, pointerTargetWidth, crowdedMarksNote, MIN_POINTER_TARGET, slotValue, slotValues, slotPress,
  noSlotValuesNote, ambiguousSlotNote, type SlotRow, logScale, logDomain, extentFor, roomyExtent,
  EXTENT_ROOM, roundTicks, roundStep, stepDecimals, roundToAxis, ticksThatFit, roundTicksThatFit,
  labelsFit, labelCentre, squeezedLength, TICK_CHAR_PX, TICK_LINE_PX, TICK_GAP_PX, TICK_SLANT_DEG,
  TICK_SLANT_DROP, scaleFor, placeable, padFor, logTicks, logTickLabel, excludedNote, padOnSide,
  type LinearScale, type ChartDomain, type ScaleKind, type ScaleBuilder, type AxisSide, outsideNotes,
  dateOfEpoch, type OutsideAsk, zeroGuideFor, zeroGuideNotes, type ZeroGuide, type ZeroGuideAsk, Axis,
  placeTicks, type AxisProps, type AxisOrient, type AxisTick, AxisLabel, type AxisLabelProps,
  scaleHueStyle, SCALE_HUE_VAR, defaultCompat, type Compatibility, useHorizontalBrush, BrushOverlay,
  type BrushGeometry, type BrushHandlers, type BrushOverlayProps, type ChartDrag,
  type HorizontalBrush, type HorizontalBrushOptions, type BrushRange, type HeldRange, type Continues,
  valueOnScale, type BrushKeyOptions, type Said, pointEmission, togglePointEmission, matchEmission,
  toggleInSetEmission, clickEmission, walkEmission, toggleWalkEmission, keyActivates,
  useKeepPredicate, useBrightPredicate, selectedValue, selectedSet, inSet, markClass, dimClass,
  useReencodePicker, type ReencodePicker, announce, useRovingFocus, rovingTarget, type RovingFocus,
  type RovingFocusOptions, type RovingItemProps, type RovingKeyEvent, type RoundTick, type LabelEdges,
} from './primitives/index.js';
export {
  VizCockpit, orderCharts, reorderIds, THUMBNAIL_DRAW_HEIGHT, type VizCockpitProps, type CockpitChart,
  type CockpitReport, type CockpitAside, type CockpitMenuItem, type CockpitSlideshow,
  COCKPIT_LAYOUT_SCOPE, COCKPIT_ORDER_PROP, COCKPIT_ORDER_SEPARATOR, LAYOUT_SCOPE_PREFIX,
  cockpitSlots, homeSaid, layoutViewId, cellOrderFromLayoutValue, cellOrderToLayoutValue,
  type CockpitSlots, useLayoutMorph, VizModal, type VizModalProps, VizPanel, VizCard,
  type VizPanelProps, type VizCardProps,
} from './layout/index.js';
export {
  VizScatter, type VizScatterProps, type ScatterDatum, type RegressionGeom, VizBar, type VizBarProps,
  type BarDatum, VizLine, lineCompat, type VizLineProps, type LinePoint, type DatedLinePoint,
  type BandLinePoint, type NumericLinePoint, VizMap, type VizMapProps, type RegionDatum,
  type GeoFeature, type GeoFeatureCollection, type GeoGeometry, type GeoRing, VizTable,
  type VizTableProps, type TableRow, type SortDirection, type TableSortState, VizHistogram,
  type VizHistogramProps, type HistogramBinDatum, VizHeatmap, type VizHeatmapProps,
  type HeatmapCellDatum, VizBoxPlot, type VizBoxPlotProps, type BoxPlotDatum, VizFrame, FRAME_PADS,
  CAPTION_ROOM, isFrameChartKind, framePad, framePlotBox, frameLayerBox, type VizFrameProps,
  type VizFrameLayer, type FrameChartKind, type FrameAxis, type FrameLayerDraw, type FramePad,
  type FramePlotBox, type WarningPlacement, VizNetwork, type VizNetworkProps, type NetworkNode,
  type NetworkEdge, type NetworkWalk, EncodingPicker, type EncodingPickerProps, boundField, hoverPort,
  type HoverPort, type HoverRows, hoverOn, hoverPortOn, partlyOn, renderHoverOn, rowsOn,
  type HoverState, type TableHover, renderFieldLabelsOn, markHover, hoverAttrs, hoverWords,
  type MarkHover, locateInPlot, type BandChannel, type ChannelGeometry, type MarkAnswer,
  type NumberChannel, type PlotGeometry, type SvgBox, groupColor, MAX_GROUPS, type DateOrderReading,
  type DateOrderNote, type NearbyInput, type NearbyOptions, type NearbyPick, type NearbyPickById,
  type PickMode, type PickRegion,
} from './charts/index.js';
export {
  MAX_FACETS, type FacetDescription, type FacetPanelDescription, mountFacetGrid,
  type FacetGridOptions, type FacetGridState, type FacetSource, type MountedFacetGrid,
} from './facets/index.js';
export {
  TimeTravelBar, type TimeTravelBarProps, type TimeBarButton, timeTravelModel, stepWriter,
  railKeyTarget, railTabStop, RAIL_PAGE, type RailKey, type TimeTravelInput, type TimeTravelModel,
  type ExploreModel, type PresentModel, type PresentStop, type RailBar, type RailCoverage,
  type StepWriter, useTimeTravel, timeTravelOf, type TimeTravel, BookmarkModal,
  type BookmarkModalProps, type BookmarkAnswer, BranchMap, undoBlockReason, type BranchMapProps,
  orderedBookmarks, currentBookmarkIndex, bookmarkTarget, bookmarkRefTarget, bookmarkByRef, railPlace,
  railIndexAt, railScope, type RailScope,
} from './time/index.js';
export {
  BranchPill, type BranchPillProps, PathsModal, type PathsModalProps, CompareModal,
  type CompareModalProps, ForkToast, type ForkToastProps, DiscardModal, type DiscardModalProps,
  AdoptToast, type AdoptToastProps,
} from './branches/index.js';
export {
  CommitLog, type CommitLogProps, FdrLedger, type FdrLedgerProps, GapsPanel, type GapsPanelProps,
  ReadinessPanel, type ReadinessPanelProps, formatCommitValue, SelectionChips, chipWords, keptClauses,
  narrowedWords, travelledWords, type SelectionChipsProps, ColumnFilter, type ColumnFilterProps,
  type ColumnFilterOutcome, CONDITION_WORDS, conditionColumnName, conditionEmission, conditionsFor,
  conditionWords, type AskedCondition, type ConditionAnswer, type ConditionColumn,
  type ConditionOperator, ProseText, pieces, marks, marksBetween, runs, type ProseTextProps,
  type Mark, type Run, PhraseLink, type PhraseLinkProps, phraseCheck, type PhraseCheck,
  type PhraseTone, usePointedRef, type PointingHandlers, SavedSelections, type SavedSelectionsProps,
} from './panels/index.js';
export {
  Sources, derivedWords, sourceWords, tableCountWords, type SourcesProps,
} from './sources/index.js';
export {
  NoteCell, noteRecord, type NoteCellProps, type NoteSaveOutcome, linkablesOf, mentionWorldOf,
  bracketSafe, RECENT_COMMITS, type Linkable, analystTag, modelTag, noteAuthorName, noteByline,
  sameAuthor, slotsByline, type NoteAuthor,
} from './notes/index.js';
// words linked to the charts both ways, through the one hover owner: the dashboard's one hover, the rows a cited saved selection holds, one text's voice
export {
  createDashboardHover, useDashboardHover, useDashboardPin, type DashboardHover, type HoverPin,
  attentionOf, useSavedRows, usePhraseLinking, savedRowsWhen, useMomentRows, type MomentRows,
  type PhraseLinking, type SavedRowsSource, phraseRows, phraseMark, drawnWords, filteredWords,
  partlyWords, pointedWords, litRefs, type LitNow, type LitRef, citedLink, citedLinkTag,
  ROWS_BEING_READ, type CitedLinkKind, type CitedLinkParts, type CitedLinkProps, type CitedTarget,
  CitedLink, type CitedLinkComponentProps, type PhraseRows, useLinkedPhrases, bothHandlers,
  viewTableOf, type LinkedPhrase, type LinkedPhrasesOptions, type PhrasePin,
} from './linkedPhrases/index.js';
// the Sheet's PUBLIC surface: the renderer, the two adapters, the cache the
// grid composes, and the port's types. The pure helpers stay in
// `./sheet/index.js` for a host that builds its own renderer over the port.
export { Sheet } from './sheet/Sheet.js';
export type { SheetProps } from './sheet/Sheet.js';
// the ONE sentence for a clause that reached a surface and filtered nothing
// (`ReachingClause.narrowed`, quoted): the Sheet is its one caller inside the
// package, and a host drawing its own surface over the same reaching answer
// composes the same words rather than paraphrasing the library's reason
export { narrowedSaid, travelledSaid } from './sheet/Sheet.js';
// a sheet's ARRANGEMENT is an act: the host lands one prop at a time and reads
// each back at the cursor (`sort`, `hidden`, `order`, `frozen`)
export { arrangeColumns, sheetFrozenOf, sheetHiddenOf, sheetLayoutViewId, sheetOrderOf, sheetSortOf } from './sheet/arrangement.js';
export type { SheetArrangementProp, SheetArrangementValues } from './sheet/arrangement.js';
export { AddColumn } from './sheet/AddColumn.js';
export type { AddColumnOutcome, AddColumnProps } from './sheet/AddColumn.js';
export { AddAggregate } from './sheet/AddAggregate.js';
export type { AddAggregateOutcome, AddAggregateProps } from './sheet/AddAggregate.js';
// copy and export are READS: no act, no commit — the files carry their address instead
export { ExportRows } from './sheet/ExportRows.js';
export type { ExportFile, ExportRowsProps } from './sheet/ExportRows.js';
export { sessionSheetData } from './sheet/sessionSheetData.js';
export type { SessionSheetOptions, SheetSessionLike } from './sheet/sessionSheetData.js';
export { httpSheetData, NO_FIND_DOOR } from './sheet/httpSheetData.js';
export type { FetchLike, HttpSheetOptions } from './sheet/httpSheetData.js';
export { createBlockCache } from './sheet/blockCache.js';
export type { BlockCache, BlockCacheOptions, BlockKeyParts, RangeFetch } from './sheet/blockCache.js';
export type { SheetCapabilities, SheetColumn, SheetData, SheetFindAnswer, SheetFindRequest, SheetRefusal, SheetWindow, SheetWindowRequest } from './sheet/types.js';
export {
  Workbook, derivedSheetTab, type WorkbookProps, type WorkbookSheet, type WorkbookTab,
} from './workbook/index.js';
// "can it be seen there?" — one DOM function of (element, point), the page's question beside the charts' locate port
export {
  seenAt, type SeenAt,
} from './onScreen/index.js';

// Single-chart SVG and PNG export and readback of host-supplied provenance.
export { bindChartExport, exportView, readViewExport } from './export/index.js';
export type { ChartExportRecord, ChartPngRecord, ChartProvenance, ChartExportFrame, ChartPaint, ChartExportOptions, ChartPngExportOptions, ExportRenderer } from './export/index.js';
export {
  DashboardContextProvider, DashboardContextScope, useExpectedCharts, createDashboardContext,
  type DashboardContext, type DashboardUpdate, useCustomChart, useChartDescription,
  type ChartDescriptionInput, type DashboardSnapshot, type DashboardContextOptions,
  type ChartDescription, type ChartChannel, type ChartSelection, applyDashboardUpdate,
} from './chartContext/index.js';
