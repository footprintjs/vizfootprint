import { SVG } from './staticSvg.js';
import type { ChartExportRecord } from './provenance.js';

/** The plot keeps its own viewport. The caption gets a single line, long warnings wrap below it. */
export function appendFooter(root: Element, record: ChartExportRecord, width: number, height: number, caption: boolean) {
  const lines: string[] = [];
  const description = `${record.viewId} · revision ${record.revision} · commit ${record.commit ?? 'root'} · ${record.exportedAt}`;
  // Fixed-pitch text and textLength give each line a known advance even in a different viewer.
  const columns = Math.max(1, Math.floor((width - 16) / 8));
  if (caption) {
    const brief = `Revision ${record.revision.slice(0, 12)} · commit ${record.commit?.slice(0, 12) ?? 'root'} · ${record.exportedAt.slice(0, 10)}`;
    const letters = Array.from(brief);
    lines.push(letters.length <= columns ? brief : letters.slice(0, columns - 1).join('') + '…');
  }
  for (const warning of record.warnings) {
    const letters = Array.from(warning);
    for (let start = 0; start < letters.length; start += columns) {
      lines.push(letters.slice(start, start + columns).join(''));
    }
  }

  for (const [index, line] of lines.entries()) {
    const text = root.ownerDocument.createElementNS(SVG, 'text');
    const advance = Array.from(line).length * 8;
    text.setAttribute('x', '8');
    text.setAttribute('y', String(height + 17 * (index + 1)));
    text.setAttribute('font-family', 'monospace');
    text.setAttribute('font-size', '12');
    text.setAttribute('textLength', String(advance));
    text.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    text.textContent = line;
    if (caption && index === 0) {
      const title = root.ownerDocument.createElementNS(SVG, 'title');
      title.textContent = description;
      text.append(title);
    }
    root.append(text);
  }
  const pageHeight = height + lines.length * 17 + (lines.length ? 4 : 0);
  root.setAttribute('width', String(width));
  root.setAttribute('height', String(pageHeight));
  root.setAttribute('viewBox', `0 0 ${width} ${pageHeight}`);
}
