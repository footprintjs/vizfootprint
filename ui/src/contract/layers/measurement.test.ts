// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {
  bindRenderer, createDashboardContext, createErrorBarsAdapter, defaultLayerAdapters,
  emptySelection, layeredRenderer, type LayerAdapter, type ResolvedChannel,
} from '../../index.js';
import { createVizDashboardAssistant } from '../../pointer/index.js';

const point = defaultLayerAdapters.find(layer => layer.kind === 'point')!;
const wrapped: LayerAdapter = { ...point, mount: (...args) => point.mount(...args) };
const callbacks = { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() };
const axis = { mode: 'shared', basis: 'rows', guide: 'merged', scale: 'quantitative', domain: [0, 50] } as ResolvedChannel;
const rows = [{ id: 'k', dose: 6, response: 23, low: 18, high: 28 }];
const encodings = { x: 'dose', y: 'response' };

afterEach(() => vi.restoreAllMocks());

it.each([true, false])('the frame applies includeValues=%s to both point and range readers', async includeValues => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 40, 40));
  for (const adapter of [point, wrapped]) {
    const dashboardContext = createDashboardContext({ includeValues });
    const assistant = createVizDashboardAssistant(dashboardContext, {
      frames: ['plot'], revision: () => '1', pages: true,
      charts: ['plot~points', 'plot~range'].map(viewId => ({ viewId, title: viewId, field: 'response', unit: 'units' })),
    });
    const pointScreen = assistant.marks('plot~points');
    const attach = vi.fn(pointScreen.attach);
    const screen = vi.fn((address: string) => assistant.marks(address));
    const renderer = layeredRenderer({
      adapters: [adapter, createErrorBarsAdapter({ screen })],
      layers: { points: { kind: 'point', pointScreen: { ...pointScreen, attach } }, range: { kind: 'errorbar' } },
    });
    const host = document.body.appendChild(document.createElement('div'));
    const bound = bindRenderer(renderer, host, { viewId: 'plot', callbacks, dashboardContext });
    if (!bound.ok) throw Error(bound.gap.detail);
    try {
      const state = {
        rows, encodings, selection: emptySelection('plot'), hover: null, size: { width: 480, height: 320 },
        theme: {}, frame: { x: axis, y: axis }, layers: [
          { layerId: 'points', table: 't', rows, encodings },
          { layerId: 'range', table: 't', rows, encodings: { x: 'dose', y: 'low', y2: 'high' } },
        ],
      };
      bound.view.update(state);
      bound.view.update({ ...state });
      expect(host.querySelectorAll('.vzf-dot')).toHaveLength(1);
      expect(host.querySelectorAll('.vzf-error-bar')).toHaveLength(1);
      expect(attach).toHaveBeenCalledTimes(includeValues ? 1 : 0);
      expect(screen).toHaveBeenCalledTimes(includeValues ? 1 : 0);
      const turn = assistant.prepare();
      for (const [chart, measures] of [['c1', [23]], ['c2', [18, 28]]] as const) {
        const reply = await turn.call('chart_context', { chart, limit: 3 });
        expect(reply).toMatchObject(includeValues
          ? { ok: true, marks: measures.map(measure => ({ measure })) }
          : { ok: false, reason: 'unavailable' });
      }
    } finally {
      bound.view.unmount();
      assistant.dispose();
      host.remove();
    }
  }
});

it.each([true, false])('a direct point mount applies includeValues=%s on mount and redraw', includeValues => {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const draw = {
    viewId: 'plot', layerId: 'points', rows, encodings, callbacks, selection: emptySelection('plot'),
    hover: null, width: 480, height: 320, axes: true, domain: {},
  };
  const attach = vi.fn(() => vi.fn());
  const layer = point.mount(g, draw, { kind: 'point', pointScreen: { attach } }, { includeValues, report: vi.fn() });
  try {
    layer.update({ ...draw });
    expect(g.querySelectorAll('.vzf-dot')).toHaveLength(1);
    expect(attach).toHaveBeenCalledTimes(includeValues ? 1 : 0);
  } finally {
    layer.unmount();
  }
});
