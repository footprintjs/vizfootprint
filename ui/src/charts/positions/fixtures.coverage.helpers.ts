import {
  barRenderer, boxPlotRenderer, heatmapRenderer, histogramRenderer, lineRenderer,
  networkRenderer, scatterRenderer, emptySelection, RENDERER_PROTOCOL_VERSION,
  type Renderer, type RenderRow,
} from '../../index.js';

export const inputs = [
  { name: 'point', factory: scatterRenderer, selector: '.vzf-dot', x: 'x', y: 'y' },
  { name: 'line', factory: lineRenderer, selector: '.vzf-line-dot', x: 'x', y: 'y' },
  { name: 'bar', factory: barRenderer, selector: '.vzf-barrect', x: 'category', y: 'count' },
  { name: 'histogram', factory: histogramRenderer, selector: '[data-bucket]', x: 'x0', y: 'count' },
  { name: 'box plot', factory: boxPlotRenderer, selector: '[data-box]', x: 'category', y: 'median' },
  { name: 'heatmap', factory: heatmapRenderer, selector: '[data-cell]', x: 'x0', y: 'y' },
  { name: 'network', factory: networkRenderer, selector: '[data-node]', x: 'x', y: 'y' },
];

export function row(n: number) {
  return { id: String(n), category: n, x: n, y: n, x0: n, x1: n + 1, count: n,
    q1: n, median: n, q3: n, whiskerLo: n, whiskerHi: n };
}

export function mount(renderer: Renderer) {
  const el = document.createElement('div');
  const mounted = renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v',
    callbacks: { emit() {}, navigate() {}, hover() {}, reencodeRequest() {} } });
  return { el, draw(rows: readonly RenderRow[]) {
    mounted.update({ rows, encodings: { x: 'x', y: 'y', category: 'category' }, selection: emptySelection('v'),
      size: { width: 520, height: 340 }, hover: null, theme: {} });
  }, close: () => mounted.unmount() };
}
