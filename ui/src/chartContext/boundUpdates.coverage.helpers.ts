import { expect, vi } from 'vitest';
import { bindRenderer } from '../contract/bind.js';
import {
  barRenderer, boxPlotRenderer, heatmapRenderer, histogramRenderer,
  lineRenderer, mapRenderer, networkRenderer, scatterRenderer, tableRenderer,
} from '../contract/renderers.js';
import { emptySelection } from '../contract/selection.js';
import type { Renderer, RenderState } from '../contract/types.js';
import type { ChartDescription, DashboardContext } from './index.js';

export function open(renderer: Renderer, viewId: string, dashboardContext: DashboardContext, layerIds?: string[]) {
  const el = document.createElement('div');
  const callbacks = () => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
  const bound = bindRenderer(renderer, el, {
    viewId, dashboardContext, callbacks: callbacks(),
    ...(layerIds && { layers: { layerIds, callbacksFor: callbacks } }),
  });
  if (!bound.ok) throw Error(bound.gap.code);
  return {
    el, close: () => bound.view.unmount(),
    draw: (state: Pick<RenderState, 'rows' | 'encodings' | 'layers' | 'frame'>) => {
      expect(bound.view.update({
        ...state, selection: emptySelection(viewId), hover: null, theme: {}, size: { width: 580, height: 300 },
      })).toEqual({ ok: true });
    },
  };
}

type Case = {
  kind: ChartDescription['kind'];
  renderer: Renderer;
  before: Pick<RenderState, 'rows' | 'encodings'>;
  after: Pick<RenderState, 'rows' | 'encodings'>;
  channel: string;
  fields: readonly [string, string];
};
export const point = { id: 'p', x: 1, cost: 2, speed: 3 };
const bin = { x0: 1, x1: 2, count: 4, y: 'A' };
const box = { category: 'A', whiskerLo: 1, q1: 2, median: 3, q3: 4, whiskerHi: 5, count: 12 };
const region = { area: 'East', zone: 'East', value: 3 };
const node = { id: 'n', name: 'node', x: 2, y: 3 };
export const cases: readonly Case[] = [
  ...(['scatter', 'line'] as const).map(kind => ({
    kind, renderer: kind === 'scatter' ? scatterRenderer() : lineRenderer(),
    before: { rows: [point], encodings: { x: 'x', y: 'cost' } },
    after: { rows: [point], encodings: { x: 'x', y: 'speed' } },
    channel: 'y', fields: ['cost', 'speed'] as const,
  })),
  {
    kind: 'bar', renderer: barRenderer(),
    before: { rows: [{ area: 'A', count: 12 }], encodings: { category: 'area' } },
    after: { rows: [{ zone: 'B', count: 18 }], encodings: { category: 'zone' } },
    channel: 'x', fields: ['area', 'zone'],
  },
  {
    kind: 'histogram', renderer: histogramRenderer(),
    before: { rows: [bin], encodings: { x: 'cost' } },
    after: { rows: [bin], encodings: { x: 'speed' } },
    channel: 'x', fields: ['cost', 'speed'],
  },
  {
    kind: 'heatmap', renderer: heatmapRenderer(),
    before: { rows: [bin], encodings: { x: 'cost', y: 'area' } },
    after: { rows: [bin], encodings: { x: 'cost', y: 'zone' } },
    channel: 'y', fields: ['area', 'zone'],
  },
  {
    kind: 'boxplot', renderer: boxPlotRenderer(),
    before: { rows: [box], encodings: { x: 'category', y: 'cost' } },
    after: { rows: [box], encodings: { x: 'category', y: 'speed' } },
    channel: 'y', fields: ['cost', 'speed'],
  },
  {
    kind: 'network', renderer: networkRenderer(),
    before: { rows: [node], encodings: { key: 'id', x: 'x', y: 'y' } },
    after: { rows: [node], encodings: { key: 'name', x: 'x', y: 'y' } },
    channel: 'node', fields: ['id', 'name'],
  },
  {
    kind: 'map', renderer: mapRenderer({ geo: { type: 'FeatureCollection', features: [
      { type: 'Feature', properties: { name: 'East' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [0, 1], [1, 1], [1, 0], [0, 0]]] } },
    ] } }),
    before: { rows: [region], encodings: { region: 'area' } },
    after: { rows: [region], encodings: { region: 'zone' } },
    channel: 'region', fields: ['area', 'zone'],
  },
  {
    kind: 'table', renderer: tableRenderer({ columns: ['id', 'cost'] }),
    before: { rows: [point], encodings: {} },
    after: { rows: [point, { ...point, id: 'q' }], encodings: {} },
    channel: 'column2', fields: ['cost', 'cost'],
  },
];
