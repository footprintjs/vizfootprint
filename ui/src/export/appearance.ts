/** A static stock SVG uses these paint, text and geometry properties. Resolve inherited chart CSS
 * on the mounted node, before it loses the host stylesheet and CSS variables. */
export const paintProperties = (
  'color fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-dashoffset ' +
  'stroke-linejoin stroke-linecap stroke-miterlimit opacity display visibility overflow clip-path clip-rule ' +
  'font-family font-size font-style font-weight font-variant-numeric text-anchor dominant-baseline ' +
  'filter mask marker-start marker-mid marker-end alignment-baseline baseline-shift direction unicode-bidi letter-spacing word-spacing white-space ' +
  'paint-order vector-effect shape-rendering stop-color stop-opacity transform transform-origin transform-box'
).split(' ');

// SVG2 makes these shape coordinates styleable. An author rule can override the DOM attribute.
const geometry: Readonly<Record<string, readonly string[]>> = {
  circle: ['cx', 'cy', 'r'],
  ellipse: ['cx', 'cy', 'rx', 'ry'],
  rect: ['x', 'y', 'width', 'height', 'rx', 'ry'],
  path: ['d'],
};

export function inlineAppearance(from: Element, to: SVGElement, css: CSSStyleDeclaration) {
  for (const name of [...paintProperties, ...(geometry[from.localName] ?? [])]) {
    const value = css.getPropertyValue(name);
    if (value) to.style.setProperty(name, localPaint(value, from));
  }
}

export function localPaint(value: string, source: Element): string {
  if (!/url\(/i.test(value)) return value;
  const match = /^url\(["']?([^"')]+)["']?\)$/i.exec(value);
  const url = match && new URL(match[1]!, source.baseURI);
  const page = new URL(source.ownerDocument.URL);
  page.hash = '';
  if (!url?.hash || url.href.split('#')[0] !== page.href) {
    throw new Error('Chart export requires a local SVG paint reference.');
  }
  return `url(${url.hash})`;
}
