import { barLayer } from './bar.js';
import { boxPlotLayer } from './boxplot.js';
import { histogramLayer } from './histogram.js';
import { lineLayer } from './line.js';
import { pointLayer } from './point.js';
import type { LayerAdapter } from './types.js';

/**
 * THE LIBRARY'S OWN FIVE KINDS, the list a frame draws with when it is handed
 * none (`layeredRenderer({ adapters })`). In this order, because a refusal
 * names the kinds a frame draws in the order of its list.
 */
export const defaultLayerAdapters: readonly LayerAdapter[] = Object.freeze([lineLayer, barLayer, pointLayer, histogramLayer, boxPlotLayer]);
