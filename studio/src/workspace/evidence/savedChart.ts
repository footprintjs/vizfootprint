import type { ReactNode } from 'react';
import { contentNameOfText } from 'vizfootprint/def';
import { pinCitation, verifyFigure, type WorkspaceCitation, type WorkspaceFigure } from './citation.js';

interface ChartAddress {
  readonly citation: WorkspaceCitation;
  /** A local, versioned renderer key. */
  readonly renderer: string;
  /** Stable identity within this snapshot, never a screen position. */
  readonly mark: string;
}

/** Sensitive, detached evidence. Authorize every read, including reads of the binding. */
export interface SavedChart extends ChartAddress {
  /** JSON encoded at capture time. */
  readonly data: string;
  /** Detects a mismatched snapshot or address. The host authenticates the stored record. */
  readonly binding: string;
}

/** Validate the schema and resolve exactly one mark. Decline stale or ambiguous targets. */
export type ChartRenderer = (data: unknown, mark: string, citation: WorkspaceCitation) =>
  | (Omit<WorkspaceFigure, 'citation' | 'signal' | 'render'> & {
      draw(highlightedMark: string | undefined): ReactNode;
    })
  | undefined;

function address({ citation, renderer, mark }: ChartAddress): ChartAddress {
  if (typeof renderer !== 'string' || !renderer.trim() || typeof mark !== 'string' || !mark.trim()) {
    throw new Error('A chart needs a renderer and a mark.');
  }
  return { citation: pinCitation(citation), renderer, mark };
}

// JSON.stringify calls toJSON before any replacer. Check the original own
// descriptors first, including data which the serializer would silently drop.
function plain(value: unknown, stack = new Set<object>()): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0);
  if (typeof value !== 'object' || stack.has(value)) return false;
  const proto = Object.getPrototypeOf(value);
  const array = Array.isArray(value);
  if (array ? proto !== Array.prototype : proto !== null && proto !== Object.prototype) return false;
  const keys = Reflect.ownKeys(value);
  if (array && keys.length !== value.length + 1) return false;
  stack.add(value);
  for (const [i, key] of keys.entries()) {
    if (array && key === 'length') continue;
    if (typeof key !== 'string' || (array && key !== String(i))) return false;
    const property = Object.getOwnPropertyDescriptor(value, key)!;
    if (!property.enumerable || !('value' in property) || !plain(property.value, stack)) return false;
  }
  stack.delete(value);
  return true;
}

// address() fixes field order and strips grant metadata. Bind the exact JSON
// bytes, since even object key order can affect a chart's category order.
function binding(key: ChartAddress, data: string) {
  return contentNameOfText('inline', JSON.stringify(['workspace-chart@1', key]) + data);
}

/** Capture the chart's plain JSON data, including its scales and gaps, at the approved revision. */
export function captureChart(chart: ChartAddress & { readonly data: unknown }): SavedChart {
  const key = address(chart);
  const { data } = chart;
  if (!plain(data)) throw new Error('Saved charts require plain JSON values.');
  const encoded = JSON.stringify(data);
  return Object.freeze({ ...key, data: encoded, binding: binding(key, encoded) });
}

/** After authorizing a saved chart, use the same figure in a pin, article or slide. */
export function restoreChart(
  saved: SavedChart, renderers: ReadonlyMap<string, ChartRenderer>, signal?: AbortSignal,
): WorkspaceFigure | undefined {
  try {
    if (signal?.aborted) return;
    const key = address(saved);
    const { data } = saved;
    if (typeof data !== 'string' || saved.binding !== binding(key, data)) return;
    const { citation, mark, renderer } = key;
    const chart = renderers.get(renderer)?.(JSON.parse(data), mark, citation);
    if (!chart) return;
    return verifyFigure(citation, () => ({
      ...chart, citation, signal,
      render: lit => signal?.aborted ? null : chart.draw(lit ? mark : undefined),
    }));
  } catch {
    return;
  }
}
