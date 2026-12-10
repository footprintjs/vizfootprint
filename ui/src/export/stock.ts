import { barRenderer, boxPlotRenderer, heatmapRenderer, histogramRenderer, lineRenderer,
  mapRenderer, networkRenderer, scatterRenderer } from '../contract/renderers.js';
import type { Renderer } from '../contract/types.js';

const stocks = [barRenderer, boxPlotRenderer, heatmapRenderer, histogramRenderer,
  lineRenderer, mapRenderer, networkRenderer, scatterRenderer] as const;
export type StockFactory = typeof stocks[number];

export function stockRenderer<F extends StockFactory>(factory: F, args: Parameters<F>): Renderer {
  if (!stocks.includes(factory)) throw new Error('Chart export requires a stock SVG renderer factory.');
  return Reflect.apply(factory, undefined, args);
}
