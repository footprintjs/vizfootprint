import { appendFooter } from './footer.js';
import { recordKind } from './record.js';
import { staticPlot, SVG } from './staticSvg.js';
import { chartWarnings } from './warnings.js';
import type { ChartExportRecord } from './provenance.js';

/** Keep a detached copy of the completed drawing; export time and caption choice belong to each file. */
export function captureDrawing(element: Element, basis: Omit<ChartExportRecord, 'exportedAt'>) {
  const doc = element.ownerDocument.implementation.createDocument(SVG, 'svg', null);
  const notices = chartWarnings(element);
  const { drawing, width, height } = staticPlot(element, doc, notices.nodes);
  if (drawing.getAttribute('aria-busy') === 'true') throw new Error('The chart is still drawing.');
  const warnings = [...notices.words, ...basis.warnings];
  const record = () => ({ ...basis, warnings, exportedAt: new Date().toISOString() });
  const svg = (caption: boolean) => {
    const root = doc.createElementNS(SVG, 'svg');
    const metadata = doc.createElementNS(SVG, 'metadata');
    const metadataRecord = record();
    metadata.setAttribute('data-format', recordKind);
    metadata.setAttribute('data-version', '1');
    metadata.textContent = JSON.stringify(metadataRecord);
    root.append(metadata, drawing);
    appendFooter(root, metadataRecord, width, height, caption);
    return new XMLSerializer().serializeToString(root);
  };
  return { record, svg };
}
