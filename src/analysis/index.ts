/**
 * vizfootprint/analysis (L3) — what any calculation answers, or is handed, and what a chart draws with: the network
 * layouts, `pearson` and `mean`. Nothing here loads an engine, not even as a type.
 *
 * What makes a calculation is in `vizfootprint/calculations`: the twelve of the library, `defineAnalysis` for your own,
 * and their parts. See ./README.md.
 */

export {
  layered,
  grid,
  stress,
  networkMap,
  type PlacedMap,
  type LayoutInput,
  type NetworkLayout,
  type NodePlace,
  type NodeSize,
  placesOnMap,
  type MapPlacing,
  type MapShape,
  adjacencyOf,
  distancesOf,
  place,
  LayoutError,
  LAYOUT_ALGORITHMS,
  LAYOUT_NODE_CAP,
  LAYOUT_DEFAULT_ITERATIONS,
  LAYOUT_DEFAULT_SEED,
  DEFAULT_GRAPH_COLUMNS,
  type LayoutAlgorithm,
  type LayoutAdjacency,
  type LayoutDistances,
  type PlaceOptions,
  type PlacedPositions,
  type GraphColumns,
} from './layout.js';
export { mean, pearson } from './stats.js';
export type {
  AnalysisKind,
  AnalysisOutput,
  ColumnsOutput,
  OutputColumn,
  GeometryOutput,
  ScalarOutput,
  TableOutput,
  OutputChannel,
  DegenerateResult,
  UnavailableResult,
  OutputColumnType,
  AnalysisResult,
  HonestyDecl,
  InputBinding,
  InputRole,
  AnalysisFacts,
  AnalysisModule,
  // the two halves of one shape, read together
  RelatedRows,
  AnalysisRunInput,
  AnalysisRunResult,
  RunAnalysisOptions,
  HypothesisSink,
} from './types.js';
// what an analysis with a runner of its own returns as `trace`; `traceOf` of `vizfootprint/calculations` makes one from a run of footprintjs
export type { RunSlice, RunTrace } from '../why/types.js';
// `NO_RELATED_ROWS` is the empty `RelatedRows`: the def named no table to read
// beside its own. It never means "a named table came back empty" — a table that
// could not be read stops the whole act.
export { ANALYSIS_KINDS, INPUT_ROLES, NO_RELATED_ROWS, OUTPUT_CHANNELS } from './types.js';
