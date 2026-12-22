// Implementation and design notes in layout/README.md.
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
export { layered } from './layout/layered.js';
export { grid } from './layout/grid.js';
export { networkMap } from './layout/drawn/map.js';
export type { PlacedMap } from './layout/drawn/map.js';
export { stressInPixels as stress } from './layout/drawn/stressInPixels.js';
export type { LayoutInput, NetworkLayout, NodePlace, NodeSize } from './layout/slot.js';
export { layoutAnalysis } from './layout/analysis.js';
export type { LayoutOptions } from './layout/analysis.js';
export { placesOnMap, type MapPlacing, type MapShape } from './layout/drawn/onMap.js';
