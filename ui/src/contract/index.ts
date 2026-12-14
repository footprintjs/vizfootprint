export { RENDERER_PROTOCOL_VERSION, protocolMajor, speaksSameMajor, isEmissionKind } from './types.js';
export type {
  ChartEmission,
  EmissionKind,
  RendererCapabilities,
  NavigateViewState,
  RendererCallbacks,
  RendererArrangement,
  HostHandshake,
  // protocol 1.10: one declared RESOURCE's bytes as a renderer receives them — exported in the SAME change as the handshake key that carries it
  RenderResource,
  RendererHello,
  RenderRow,
  RenderEncodings,
  // protocol 1.2: one layer of a frame — exported in the SAME change as the field that carries it
  RenderLayer,
  // protocol 1.5: one channel of the frame, resolved — the library's own shape, re-exported so a
  // renderer author reads the frame's type from the barrel it draws through
  ResolvedChannel,
  // protocol 2.3: what a person declared for one drawn field — the library's own shape, exported in the
  // SAME change as the field that carries it (`RenderState.fieldLabels`)
  TitledColumn,
  SelectionClauseView,
  RenderSelection,
  RenderState,
  MountedRenderer,
  Renderer,
  ContractGapKind,
  ContractGap,
} from './types.js';

// The layer ADDRESS (`viewId~layerId`) is minted by the library, and the marker has
// exactly one owner there (`vizfootprint/def`'s layerAddress.ts). A host that
// keys `HostHandshake.layers`, reads a commit's viewId, or finds a layer's own
// clause in `RenderSelection.clauses` needs the split and the join — so they
// ship from this barrel too, re-exported, never respelled (README, "the
// derivation helpers ship in a set").
export { LAYER_MARKER, layerAddress, splitLayerAddress, holdsLayerMarker } from 'vizfootprint/def';
export type { LayerAddressParts } from 'vizfootprint/def';

export {
  clausePredicate,
  emptySelection,
  selectionForView,
  // the rule `keepPredicate` folds by, exported so a host reading one clause by hand narrows by the SAME rule
  filtersHere,
  keepPredicate,
  selfSelectedValue,
  selfSelectedInterval,
  // the SET-1 sibling of the three above: without it a host building its own
  // chart could outline a point, an interval and a cell — but not a
  // multi-select, the one shape SET-1 added
  selfSelectedSet,
  selfSelectedCell,
  // protocol 1.3: the graph sibling of the readers above — exported in the SAME
  // change as the kind that carries it, so a renderer can never be handed a
  // clause the barrel gives it no way to read (README, "the derivation helpers
  // ship in a set")
  selfSelectedNeighbourhood,
  // the ONE reader of "is this row a walk" — a `neighbourhood` clause, or the `match` on the
  // nodes' key it travels into (`via.from`); a host that takes the walk out of its own row
  // predicate, as `VizNetwork` does, must fork on the same answer
  isWalk,
  brightPredicate, navigateDomain } from './selection.js';
export type { SelfSelectedCell, SelfSelectedSet, SelfSelectedNeighbourhood } from './selection.js';

// THE LOCATE PORT — a host asks a drawn chart where a value, a range, a box or a mark is on screen, in
// viewport CSS pixels, and the chart answers from its own scales or says why there is no place
export { locatePort, noPlace, questionWords, NO_PLACE_REASONS } from './locate.js';
export type { LocateChannel, LocatePort, LocateQuestion, LocateValue, Locator, MarkName, NoPlaceReason, Place, Revealer, ScreenBox, ScreenPoint } from './locate.js';

// THE MARKS DOORS — a declared view's rows and the selection that reaches it, folded into what each
// built-in kind draws: the marks, each listing its rows, and every row that draws nothing counted by
// reason. Pure (no React), beside the renderers that receive prepared rows (`./marks/README.md`).
export { barMarks, barRows, histogramMarks, histogramRows, pointMarks, lineMarks, tableMarks, undrawnWords } from './marks/index.js';
export type { AxisTakes, BarMarksInput, HistogramMarksInput, LineMarksInput, MarksInput, PreparedMarks, TableMark, UndrawnReason, UndrawnRows, UndrawnWordsOptions } from './marks/index.js';

export { bindRenderer } from './bind.js';
// protocol 1.11: the framing ask's outcome — exported in the SAME change as the
// call that answers it, the habit this folder's README calls "the derivation
// helpers ship in a set"
export type { BindOptions, BindResult, BoundRenderer, NavigateOutcome, UpdateOutcome, BringIntoViewOutcome, LayerBindings } from './bind.js';

export {
  reactRenderer,
  scatterRenderer,
  lineRenderer,
  barRenderer,
  mapRenderer,
  tableRenderer,
  histogramRenderer,
  heatmapRenderer,
  boxPlotRenderer,
  // protocol 1.2: the first first-party renderer that layers — exported in the SAME change as the chart it wraps
  networkRenderer,
  // R6: the first GENERIC layered renderer — the def's stack of 2D marks over one
  // margin box, one pair of scales and one guide (`VizFrame` draws it)
  layeredRenderer,
  // the frame's own words for two scales on one frame (law 3) — the ONE owner of the
  // sentence, so a host drawing its own surface over a two-axis frame quotes it, never rewrites it
  twoScalesSentence,
  // the ceiling THIS RENDERER refuses past — a size judgement about one SVG
  // frame, not a protocol limit and not the chart's: `<VizNetwork>` draws
  // whatever it is handed (renderers.tsx, "a ceiling, not a capability")
  NETWORK_NODE_CEILING,
  NETWORK_EDGE_CEILING,
} from './renderers.js';
export type {
  ReactRendererSpec,
  ScatterRendererOptions,
  LineRendererOptions,
  BarRendererOptions,
  MapRendererOptions,
  TableRendererOptions,
  HistogramRendererOptions,
  HeatmapRendererOptions,
  BoxPlotRendererOptions,
  NetworkRendererOptions,
  LayeredRendererOptions,
  LayeredLayerSpec,
} from './renderers.js';

// the LAYER PORT: a frame layer as an adapter (`./layers/README.md`). The library's own five kinds are
// adapters on it (`defaultLayerAdapters`), and `layeredRenderer({ adapters })` draws with any list.
export { defaultLayerAdapters, createErrorBarsAdapter, errorBarLayer } from './layers/index.js';
export type { LayerAdapter, LayerFacts, LayerCheck, LayerContext, LayerMount, LayerSummary, LayerRefusals, LayerKeyDraw, ColumnScale, ExtentMark } from './layers/index.js';
// what a layer is drawn from (`mount`'s and `update`'s draw), and the key a layer's `seriesKey` returns
export type { MarkDraw } from './markDraw.js';
export type { FrameSeriesKey } from '../charts/lineLegend/frameKey.js';
// the picture panel: one declared resource drawn as an image, with its text alternative and its credit line (./image/README.md)
export { imageRenderer } from './image/imageRenderer.js';
export type { ImageRendererOptions } from './image/imageRenderer.js';

export { runConformance } from './conformance.js';
export type { ConformancePlan, ConformanceLayersPlan, ConformanceReport, ConformanceStep, ConformanceStepName } from './conformance.js';
// the layer port's conformance check, beside the whole-chart one: any layer adapter runs it in its own suite (./layers/conformance/README.md)
export { checkLayerAdapter } from './layers/conformance/index.js';
export type { LayerConformanceCase, LayerConformanceReport, LayerConformanceStep, LayerConformanceStepName } from './layers/conformance/index.js';
