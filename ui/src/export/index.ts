import { appendFooter } from './footer.js';
import { recordAtPaint, type ChartExportView } from './provenance.js';
import { recordKind } from './read.js';
import { staticPlot, SVG } from './staticSvg.js';

export { readViewExport } from './read.js';
export type { ChartExportRecord, ChartExportView } from './provenance.js';

/** Export the host's last completed paint of one stock SVG view. This is a read. */
export function exportView(view: ChartExportView, options: { readonly format: 'svg'; readonly caption?: boolean }): string {
  if (options.format !== 'svg') throw new Error('This chart export supports SVG.');
  const record = recordAtPaint(view);
  const doc = view.element.ownerDocument.implementation.createDocument(SVG, 'svg', null);
  const root = doc.documentElement;
  const { drawing, width, height } = staticPlot(view.element, doc);
  const metadata = doc.createElementNS(SVG, 'metadata');
  metadata.setAttribute('data-format', recordKind);
  metadata.setAttribute('data-version', '1');
  metadata.textContent = JSON.stringify(record);
  root.append(metadata, drawing);
  appendFooter(root, record, width, height, options.caption !== false);
  return new XMLSerializer().serializeToString(doc);
}
