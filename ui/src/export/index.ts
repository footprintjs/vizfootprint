import { observeMount } from './unchangedMount.js';
import { chartWarnings } from './warnings.js';
import { appendFooter } from './footer.js';
import { recordAtPaint, type ChartExportView } from './provenance.js';
import { recordKind } from './read.js';
import { staticPlot, SVG } from './staticSvg.js';

export { readViewExport } from './read.js';
export type { ChartExportRecord, ChartExportView } from './provenance.js';

/** Export the host's last completed paint of one stock SVG view. This is a read. */
export function exportView(view: ChartExportView, options: { readonly format: 'svg'; readonly caption?: boolean }): string {
  const element = view.element;
  const paint = observeMount(element);
  try {
    if (options.format !== 'svg') throw new Error('This chart export supports SVG.');
    const notices = chartWarnings(element);
    const record = recordAtPaint(view, notices.words);
    const doc = element.ownerDocument.implementation.createDocument(SVG, 'svg', null);
    const root = doc.documentElement;
    const { drawing, width, height } = staticPlot(element, doc, notices.nodes);
    const metadata = doc.createElementNS(SVG, 'metadata');
    metadata.setAttribute('data-format', recordKind);
    metadata.setAttribute('data-version', '1');
    metadata.textContent = JSON.stringify(record);
    root.append(metadata, drawing);
    appendFooter(root, record, width, height, options.caption !== false);
    const file = new XMLSerializer().serializeToString(doc);
    paint.assertUnchanged();
    return file;
  } finally {
    paint.disconnect();
  }
}
