import { bindRenderer, type BindOptions } from '../contract/bind.js';
import { exportBinding } from './binding.js';
import { stockRenderer, type StockFactory } from './stock.js';

export { exportView } from './binding.js';
export { readChartCsv } from './csv/file.js';
export type { ChartCsvAccess } from './csv/access.js';
export { readViewExport } from './read.js';
export type { ChartPaint, ChartExportOptions, ChartPngExportOptions, ChartCsvExportOptions, ChartExportFrame, ExportRenderer } from './binding.js';
export type { ChartExportRecord, ChartProvenance } from './provenance.js';

const mounts = new WeakSet<Element>();

/** This binding owns all updates of a stock chart in its dedicated mount until unmount. */
export function bindChartExport<F extends StockFactory>(factory: F, element: Element, options: BindOptions, ...args: Parameters<F>) {
  if (mounts.has(element)) throw new Error('This element already has an exportable chart.');
  mounts.add(element);
  const release = () => { mounts.delete(element); };
  try {
    const bound = bindRenderer(stockRenderer(factory, args), element, { ...options });
    if (bound.ok) return { ok: true as const, view: exportBinding(bound.view, element, release) };
    release();
    return bound;
  } catch (error) {
    release();
    throw error;
  }
}

export type { ChartPngRecord } from './png/metadata.js';
