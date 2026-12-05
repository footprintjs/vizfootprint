import { emptySelection, layeredRenderer, lineRenderer, RENDERER_PROTOCOL_VERSION, type ChartEmission, type RendererCallbacks } from '../../src/contract/index.js';

const encodings = { x: 'step', y: 'value', color: 'series' };
const longName = 'Long series name across the entire narrow chart';
const series = ['North', 'South', longName];
const axis = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative' } as const;
const frame = { x: { ...axis, domain: [1, 3] }, y: { ...axis, domain: [2, 9] } } as const;
const events: { layer: string; emission: ChartEmission }[] = [];
const callbacks = (layer: string): RendererCallbacks => ({
  emit(emission) { events.push({ layer, emission }); }, hover() {}, navigate() {}, reencodeRequest() {},
});
let mounted: ReturnType<ReturnType<typeof layeredRenderer>['mount']>;

export function draw(width: number, captions: boolean) {
  mounted?.unmount();
  events.length = 0;
  const container = document.querySelector('main')!;
  container.style.width = width + 'px';
  const mark = { kind: 'line', legend: false, selectSeries: true } as const;
  const renderer = layeredRenderer({ layers: { under: mark, over: { ...mark, ...(captions && { endLabels: true }) } } });
  mounted = renderer.mount(container, { viewId: 'v', callbacks: callbacks('v'), protocolVersion: RENDERER_PROTOCOL_VERSION,
    layers: { under: callbacks('under'), over: callbacks('over') } });
  const layers = ['under', 'over'].map(layerId => {
    const values = [layerId === 'under' ? [7, 7, 7] : [3, 8, 7], [8, 3, 2], [9, 7, 5]];
    const rows = series.flatMap((name, i) => values[i]!.map((value, j) => ({ step: j + 1, value, series: name })));
    return { layerId, table: 'data', rows, encodings };
  });
  mounted.update({ layers, rows: layers[0]!.rows, encodings, frame, selection: emptySelection('v'),
    size: { width, height: 260 }, hover: null, theme: {} });
}

export const received = () => events;

export function drawSingle(width: number, series: string) {
  mounted?.unmount();
  const element = document.querySelector('main')!;
  element.style.width = width + 'px';
  mounted = lineRenderer({ legend: false, endLabels: true }).mount(element, {
    viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: callbacks('v'),
  });
  mounted.update({ rows: [1, 2, 3].map(step => ({ step, value: step, series })), encodings, frame,
    selection: emptySelection('v'), size: { width, height: 260 }, hover: null, theme: {} });
}
