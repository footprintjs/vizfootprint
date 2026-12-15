import type { ReactNode } from 'react';
import { pinCitation, verifyFigure, type WorkspaceCitation, type WorkspaceFigure } from './citation.js';

/** A detached chart. Persist only authorized data, never executable rendering code. */
export interface SavedChart {
  readonly citation: WorkspaceCitation;
  /** A local, versioned renderer key. */
  readonly renderer: string;
  /** Stable identity within this snapshot, never a screen position. */
  readonly mark: string;
  /** JSON encoded at capture time. */
  readonly data: string;
}

/** Validate the schema and resolve exactly one mark. Decline stale or ambiguous targets. */
export type ChartRenderer = (data: unknown, mark: string, citation: WorkspaceCitation) =>
  | (Omit<WorkspaceFigure, 'citation' | 'signal' | 'render'> & {
      draw(highlightedMark: string | undefined): ReactNode;
    })
  | undefined;

function address({ citation, renderer, mark }: Omit<SavedChart, 'data'>) {
  if (!renderer.trim() || !mark.trim()) throw new Error('A chart needs a renderer and a mark.');
  return { citation: pinCitation(citation), renderer, mark };
}

/** Capture the chart's plain JSON data, including its scales and gaps, at the approved revision. */
export function captureChart(chart: Omit<SavedChart, 'data'> & { readonly data: unknown }): SavedChart {
  const key = address(chart);
  const data = JSON.stringify(chart.data, (_, v: unknown) => {
    if (typeof v === 'number' && !Number.isFinite(v) ||
        typeof v === 'undefined' || typeof v === 'function' || typeof v === 'symbol') {
      throw new Error('Saved charts require JSON values.');
    }
    return v;
  });
  return Object.freeze({ ...key, data });
}

/** After authorizing a saved chart, use the same figure in a pin, article or slide. */
export function restoreChart(
  saved: SavedChart, renderers: ReadonlyMap<string, ChartRenderer>, signal?: AbortSignal,
): WorkspaceFigure | undefined {
  try {
    if (signal?.aborted) return;
    const { citation, mark, renderer } = address(saved);
    const chart = renderers.get(renderer)?.(JSON.parse(saved.data), mark, citation);
    if (!chart) return;
    return verifyFigure(citation, () => ({
      ...chart, citation, signal,
      render: lit => signal?.aborted ? null : chart.draw(lit ? mark : undefined),
    }));
  } catch {
    return;
  }
}
