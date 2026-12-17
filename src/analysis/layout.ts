/**
 * L3 — THE STRESS LAYOUT: A POSITION IS DATA.
 *
 * A layout is an ANALYSIS, not a renderer's private step. It names its
 * algorithm and its seed, reads the nodes table and the edges table beside it,
 * and writes `x` and `y` back as ordinary derived columns at the act's own slot
 * — the same path `formulaAnalysis` and `clusteringAnalysis` take. Nothing
 * about it is special downstream: the columns are filterable, they are visible
 * at the cursor, they carry the act that made them, and a replay rebuilds them
 * from the record's bytes.
 *
 * THE LAW IT FOLLOWS: a position not on the trace is a position a replay cannot
 * promise. That is the whole reason the layout runs here rather than in a mark:
 * a renderer that computed positions would produce a picture no log could
 * reproduce, and every later act — a brush over a region, a second layout that
 * warm-starts from this one — would rest on numbers nobody wrote down.
 *
 * WHAT MAKES IT REPRODUCIBLE: `makeRng` (`../fdr/rng.ts`) is the one source of
 * randomness, seeded by the record. The same seed and the same rows give
 * byte-identical positions — pinned by `layout.test.ts` and by the bench's own
 * acceptance (`bench/layout/layout.test.ts`, written before this file).
 *
 * THE ALGORITHM: seeded SGD stress majorization (Zheng, Pawar & Goodman 2019,
 * "Graph Drawing by Stochastic Gradient Descent"), over exact unweighted
 * all-pairs hop distances. Three phases, exported separately because the bench
 * measures them separately and because the cap below is a cap on ONE of them:
 *
 *   1 · {@link adjacencyOf}  nodes + edges → an undirected graph, by key
 *   2 · {@link distancesOf}  BFS from every node → the ideal distances
 *   3 · {@link place}        the seeded SGD iterations → x and y
 *
 * THE MENTAL MAP (Misue et al. 1995): a re-layout that moves everything
 * destroys the reader's map of the picture. So a node that already has a
 * finite position keeps it exactly, and only a NEW node is placed — at its
 * neighbours' centroid, or on the seeded ring when it has no placed neighbour.
 * A second layout act reads the first act's `x`/`y` through the ordinary
 * derived-column path, which is why the warm start needed no new machinery.
 *
 * First customers: `../def/builtinAnalyses.ts` (the `layout` record) and
 * `bench/layout/` (the phases, measured at 1,000 and 10,000 nodes).
 */

export {
  LAYOUT_ALGORITHMS,
  LAYOUT_NODE_CAP,
  LAYOUT_DEFAULT_ITERATIONS,
  LAYOUT_DEFAULT_SEED,
  DEFAULT_GRAPH_COLUMNS,
  LayoutError,
} from './layout/contract.js';
export type {
  LayoutAlgorithm,
  GraphColumns,
  LayoutAdjacency,
  LayoutDistances,
  PlaceOptions,
  PlacedPositions,
} from './layout/contract.js';
export { adjacencyOf, distancesOf } from './layout/graph.js';
export { place } from './layout/place.js';
export { layoutAnalysis } from './layout/analysis.js';
export type { LayoutOptions } from './layout/analysis.js';
