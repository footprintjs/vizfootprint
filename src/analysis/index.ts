/**
 * vizfootprint/analysis (L3) — declared analyses executed as footprintjs
 * flowcharts, whose outputs extend the data space through existing rails (R11).
 *
 * The four output CHANNELS (columns / geometry / scalar / table) are closed —
 * validated by the C3 mini-spike (`spikes/l3-channels/`) before that half was
 * frozen.
 *
 * What an analysis READS grew after that spike: `AnalysisDef.reads` names the
 * tables it reads BESIDE the one it runs over, a declared relation is the
 * permission (judged at the door), and `toRunInput(input, related)` receives
 * their rows — `NO_RELATED_ROWS` when it named none. See ./README.md.
 */

export { validateAnalysisDef, AnalysisDefError } from './defineAnalysis.js';
export { readRecordedScalar } from './scalarProvenance/index.js';
// Each function that makes a calculation brings the engine along (./readyMade.ts). The core takes them from their own files.
export {
  bringOverAnalysis,
  clusteringAnalysis,
  correlationAnalysis,
  defineAnalysis,
  formulaAnalysis,
  groupByAnalysis,
  layoutAnalysis,
  rankAnalysis,
  regressionAnalysis,
  traceOf,
} from './readyMade.js';
export {
  parseFormula,
  evaluateFormula,
  formulaColumnProblems,
  FormulaError,
  FORMULA_FUNCTIONS,
  type FormulaNode,
  type FormulaParse,
  type FormulaOptions,
  type FormulaColumnType,
} from './formula.js';
export {
  correlationPValue,
  normalApproxPValue,
  REGRESSION_MIN_POINTS,
  type DataRow,
} from './builtins.js';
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
  type LayoutOptions,
  type LayoutAdjacency,
  type LayoutDistances,
  type PlaceOptions,
  type PlacedPositions,
  type GraphColumns,
} from './layout.js';
export {
  bringOverColumns,
  bringOverProblems,
  broughtColumnName,
  broughtColumnNames,
  BringOverError,
  COUNTS_SUFFIX,
  type BringOverJoin,
  type BringOverCounts,
  type BringOverOptions,
  type BringOverWork,
  type BroughtColumns,
} from './bringOver.js';
export { mean, pearson, ols, quantileBins } from './stats.js';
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
  TestDecl,
  TestContext,
  ReadContext,
  AnalysisDef,
  AnalysisModule,
  // the two halves of one shape, read together
  RelatedRows,
  AnalysisRunInput,
  AnalysisRunResult,
  RunAnalysisOptions,
  HypothesisSink,
} from './types.js';
// what an analysis with a runner of its own returns as `trace`; `traceOf` makes one from a run of footprintjs
export type { RunSlice, RunTrace } from '../why/types.js';
// `NO_RELATED_ROWS` is the empty `RelatedRows`: the def named no table to read
// beside its own. It never means "a named table came back empty" — a table that
// could not be read stops the whole act.
export { ANALYSIS_KINDS, INPUT_ROLES, NO_RELATED_ROWS, OUTPUT_CHANNELS } from './types.js';

export type { RankTableOutput } from './rank.js';
export type { RankAnalysisOptions } from './rankOptions.js';
