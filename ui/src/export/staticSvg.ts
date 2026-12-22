import { inlineAppearance, localPaint, paintProperties } from './appearance.js';

export const SVG = 'http://www.w3.org/2000/svg';
const tags = new Set('svg g defs clipPath linearGradient radialGradient stop path rect circle ellipse line polyline polygon text tspan title desc'.split(' '));
const attributes = new Set((
  'id viewBox preserveAspectRatio d points x y x1 x2 y1 y2 dx dy width height cx cy r rx ry fx fy ' +
  'offset gradientUnits gradientTransform spreadMethod clipPathUnits textLength lengthAdjust ' +
  'rotate pathLength aria-label aria-hidden aria-busy ' + paintProperties.join(' ')
).split(' '));

function copyMark(from: Element, doc: Document, win: Window, notices: ReadonlySet<Element>): Element {
  if (from.namespaceURI !== SVG || !tags.has(from.localName)) {
    throw new Error(`Chart export does not support the drawing element ${from.localName}.`);
  }
  if (from.hasAttribute('href') || from.hasAttributeNS('http://www.w3.org/1999/xlink', 'href')) {
    throw new Error('Chart export requires a drawing without linked resources.');
  }
  const to = doc.createElementNS(SVG, from.localName);
  const css = win.getComputedStyle(from);
  for (const attr of from.attributes) {
    if (attributes.has(attr.name)) {
      const value = paintProperties.includes(attr.name) ? localPaint(attr.value, from) : attr.value;
      to.setAttribute(attr.name, value);
    }
  }
  inlineAppearance(from, to, css);
  for (const child of from.childNodes) {
    if (child.nodeType === 1 && !notices.has(child as Element)) to.append(copyMark(child as Element, doc, win, notices));
    if (child.nodeType === 3) to.append(child.textContent!);
  }
  return to;
}

/** An SVG that holds nothing but notices is no plot: a chart that scrolls keeps its sentences in one of their own. */
const onlyNotices = (node: Element, notices: ReadonlySet<Element>): boolean =>
  notices.has(node) || (node.children.length > 0 && [...node.children].every((child) => onlyNotices(child, notices)));

/** A chart that scrolls keeps its legend out of the SVG that does. Such a part says that it belongs under the plot. */
const underPlot = (node: Element): boolean => node.getAttribute('data-vzf-part') === 'under';

/** One SVG of the page as a copy that stands alone, as large as it is shown. A legend under a map is as large as its `viewBox`, because the map is at full size too. */
function copyPart(part: Element, doc: Document, win: Window, notices: ReadonlySet<Element>) {
  const box = part.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
  if (box?.length !== 4 || !box.every(Number.isFinite) || box[2]! <= 0 || box[3]! <= 0) {
    throw new Error('Chart export requires a finite plot viewBox with positive width and height.');
  }
  const rect = underPlot(part) ? undefined : part.getBoundingClientRect();
  const width = rect?.width || box[2]!;
  const height = rect?.height || box[3]!;
  const drawing = copyMark(part, doc, win, notices);
  drawing.setAttribute('width', String(width));
  drawing.setAttribute('height', String(height));
  return { drawing, width, height };
}

/** The plot in the middle, as on the page, and what belongs under it below. */
function stacked(parts: readonly ReturnType<typeof copyPart>[], doc: Document) {
  const [plot] = parts;
  if (parts.length === 1) return plot!;
  const drawing = doc.createElementNS(SVG, 'svg');
  const width = Math.max(...parts.map((part) => part.width));
  let height = 0;
  for (const part of parts) {
    part.drawing.setAttribute('x', String(part === plot ? (width - part.width) / 2 : 0));
    part.drawing.setAttribute('y', String(height));
    height += part.height;
    drawing.append(part.drawing);
  }
  for (const [name, value] of Object.entries({ viewBox: `0 0 ${width} ${height}`, width, height })) drawing.setAttribute(name, String(value));
  return { drawing, width, height };
}

/** The one plot of the view with the parts that belong under it, as one drawing. */
export function staticPlot(element: Element, doc: Document, notices: ReadonlySet<Element>) {
  const drawn = element.matches('svg') ? [element] : [...element.querySelectorAll('svg')].filter(
    (node) => !node.parentElement?.closest('svg'));
  const under = drawn.filter(underPlot);
  const above = drawn.filter((node) => !underPlot(node));
  // the only one is the plot, also when nothing but a notice is left to draw
  const plots = above.length === 1 ? above : above.filter((node) => !onlyNotices(node, notices));
  const plot = plots[0];
  const win = element.ownerDocument.defaultView;
  if (plots.length !== 1 || !plot?.isConnected || !win) {
    throw new Error('Chart export requires one mounted SVG plot in the supplied view.');
  }
  const { drawing, width, height } = stacked([plot, ...under].map((part) => copyPart(part, doc, win, notices)), doc);
  const ids = new Set([drawing, ...drawing.querySelectorAll('[id]')].map((node) => node.id));
  for (const node of [drawing, ...drawing.querySelectorAll('*')]) {
    for (const attr of node.attributes) {
      for (const match of attr.value.matchAll(/url\(["']?#([^)"']+)["']?\)/g)) {
        if (!ids.has(match[1]!)) throw new Error('Chart export requires every paint reference inside the plot.');
      }
    }
  }
  if (plot.getAttribute('aria-busy') === 'true') throw new Error('The chart is still drawing.');
  return { drawing, width, height };
}
