import { plotOf } from '../../charts/mapSpace.js';
import { sphericalKm } from '../spatial/area.js';
import { valid } from '../spatial/coordinates.js';
import type { SpatialPoint as Point, SpatialShape } from '../spatial/index.js';
import type { SpatialBrushProps, Tool } from './types.js';

export const maxText = 8192;
export function plot({ width, height }: SpatialBrushProps) {
  const { x, y, w, h } = plotOf(width, height);
  return { x, y, width: w, height: h };
}

/** Both routes produce the same editable source values, round-tripped at JS precision. */
export function drawnText(props: SpatialBrushProps, tool: Tool, pixels: readonly Point[]): string {
  try {
    const points = pixels.map(p => props.invert(p));
    if (!points.every(p => valid(props.coordinates, p))) return '';
    if (tool === 'lasso') return points.map(p => p.join(' ')).join(', ');
    const a = points[0]!, b = points[1]!;
    if (tool === 'radius') {
      const distance = props.coordinates === 'lonlat' ? sphericalKm(a, b) : Math.hypot(a[0] - b[0], a[1] - b[1]);
      return [a[0], a[1], distance].join(' ');
    }
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])].join(' ');
  } catch {
    return '';
  }
}

export function viewport(props: SpatialBrushProps): string {
  const { x, y, width, height } = plot(props);
  return drawnText(props, 'viewport', [[x, y], [x + width, y + height]]);
}

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
export function readShape(tool: Tool, text: string, geographic: boolean): SpatialShape | undefined {
  if (text.length > maxText) return;
  const parts = text.trim().split(/\s*,\s*|\s+/);
  if (parts.some(word => !decimal.test(word))) return;
  const values = parts.map(Number);
  if (tool === 'lasso') {
    if (values.length % 2) return;
    const points: Point[] = [];
    for (let i = 0; i < values.length; i += 2) points.push([values[i]!, values[i + 1]!]);
    return { kind: tool, points };
  }
  if (tool === 'radius') {
    if (values.length !== 3) return;
    return { kind: tool, center: [values[0]!, values[1]!], radius: values[2]!, unit: geographic ? 'km' : 'planar' };
  }
  if (values.length !== 4) return;
  return { kind: tool, bounds: [values[0]!, values[1]!, values[2]!, values[3]!] };
}
