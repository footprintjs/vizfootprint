// Implementation and design notes in render/README.md.
export { twoScalesSentence } from './layers/twoScales.js';
export type { ScatterRendererOptions } from './pointMark.js';
export type { LineRendererOptions } from './lineMark.js';
export type { BarRendererOptions } from './barMark.js';
export type { HistogramRendererOptions } from './histogramMark.js';
export type { BoxPlotRendererOptions } from './boxPlotMark.js';
export type { LayeredLayerSpec } from './layers/spec.js';

export { type ReactRendererSpec, reactRenderer } from './render/react.js';
export { scatterRenderer, lineRenderer, barRenderer, histogramRenderer, boxPlotRenderer } from './render/marks.js';
export { type MapRendererOptions, mapRenderer } from './render/map.js';
export { type HeatmapRendererOptions, heatmapRenderer } from './render/heatmap.js';
export { type TableRendererOptions, tableRenderer } from './render/table.js';
export { NETWORK_NODE_CEILING, NETWORK_EDGE_CEILING, type NetworkRendererOptions } from './render/networkData.js';
export { networkRenderer } from './render/network.js';
export { type LayeredRendererOptions, layeredRenderer } from './render/layers.js';
