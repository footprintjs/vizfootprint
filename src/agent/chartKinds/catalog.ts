import { drawsIntervalBrush, drawsZeroGuide } from '../../encoding/frame.js';
import { CHART_REQUIREMENTS, chartKindsOf } from '../../encoding/requirements.js';
import type { VizTool } from '../port.js';
import { rendererOptions } from './rendererOptions.js';

export const chartKindsDescriptor: VizTool = {
  name: 'chart_kinds',
  description: 'List built-in chart kinds, encoding channels, zero-guide axes for linear numeric scales, horizontal interval-brush scales and host renderer options. Omit kind for the full list. The list describes built-in support across dashboards.',
  inputSchema: { type: 'object', properties: { kind: { type: 'string', enum: chartKindsOf() } }, additionalProperties: false },
};

const optionsByKind: Readonly<Record<string, Readonly<Record<string, 'required' | 'optional'>>>> = rendererOptions;

export function readChartKinds(requested: unknown) {
  const kinds = chartKindsOf();
  if (requested !== undefined && (typeof requested !== 'string' || !kinds.includes(requested))) {
    return { ok: false, reason: 'PAYLOAD_INVALID', detail: 'Use a built-in chart kind, or omit kind to list them all.' };
  }
  const charts = (requested === undefined ? kinds : [requested]).map(kind => ({
    kind,
    channels: CHART_REQUIREMENTS[kind],
    zeroGuideAxes: ['x', 'y'].filter(axis => drawsZeroGuide(kind, axis)),
    intervalBrushScales: (['quantitative', 'temporal', 'categorical'] as const).filter(scale => drawsIntervalBrush(kind, scale)),
    rendererOptions: optionsByKind[kind],
  }));
  return { charts: structuredClone(charts) };
}
