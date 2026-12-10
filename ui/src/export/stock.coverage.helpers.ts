import { bindChartExport, emptySelection, lineRenderer, scatterRenderer, type RenderState, type RenderRow } from '../index.js';

export function scatterState(rows: readonly RenderRow[]): RenderState {
  return { rows, encodings: { x: 'x', y: 'y' }, selection: emptySelection(), theme: {}, hover: null,
    size: { width: 520, height: 340 } };
}
export const yFrame: RenderState['frame'] = { y: { mode: 'shared', basis: 'table', guide: 'merged',
  scale: 'quantitative', domain: [0, 10], bounds: [0, 10] } };

export function mountedChart(factory: typeof scatterRenderer | typeof lineRenderer, viewId = 'plot') {
  const element = document.createElement('main');
  document.body.append(element);
  const callbacks = { emit() {}, hover() {}, reencodeRequest() {}, navigate() {} };
  const result = bindChartExport(factory, element, { viewId, callbacks });
  if (!result.ok) throw new Error(result.gap.detail);
  return { element, view: result.view, dispose() { result.view.unmount(); element.remove(); } };
}
