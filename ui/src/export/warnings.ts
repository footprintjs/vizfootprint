/** Read each drawn notice from the dedicated view. The same nodes are relocated to the SVG
 * footer, so their text is both readable in metadata and visible exactly once. */
const noticeSelector = [
  '.vzf-frame-warnings li', '.vzf-date-order-note', '.vzf-excluded-note', '.vzf-undated-note',
  '.vzf-zero-note', '.vzf-outside-note', '.vzf-crowded-note', '.vzf-group-note', '.vzf-draw-note',
  '.vzf-legend-note', '[role="tooltip"]',
  '.vzf-path-notice', // the path over a map stays on the page, and what it says of the map does not
].join(',');

export function chartWarnings(element: Element) {
  const nodes = new Set(element.querySelectorAll(noticeSelector));
  const words = Array.from(nodes, (node) => node.textContent!.trim()).filter(Boolean);
  return { nodes, words };
}
