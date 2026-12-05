/** Geometry of a single-axis brush in the plot's SVG coordinate system. */
import type { PointerEvent } from 'react';

export type BrushAxis = 'x' | 'y';
export interface BrushRange { start: number; span: number }

export function brushPosition(axis: BrushAxis, event: PointerEvent<SVGSVGElement>, extent: number): number {
  const svg = event.currentTarget;
  const rect = svg.getBoundingClientRect();
  if (axis === 'x') return (event.clientX - rect.left) * (extent / (rect.width || extent));
  // A letterboxed SVG's visible plot can be shorter than its CSS box.
  const matrix = svg.getScreenCTM?.();
  return matrix ? matrix.inverse().transformPoint({ x: event.clientX, y: event.clientY }).y
    : (event.clientY - rect.top) * (extent / (rect.height || extent));
}

/** The measured span on one axis covers the plot along the other. */
export function BrushBand({ axis, range, crossStart, crossSpan }: {
  axis: BrushAxis; range: BrushRange | null; crossStart: number; crossSpan: number;
}): JSX.Element | null {
  if (!range || range.span <= 0) return null;
  const vertical = axis === 'y';
  return <rect className="vzf-brush" x={vertical ? crossStart : range.start} y={vertical ? range.start : crossStart}
    width={vertical ? crossSpan : range.span} height={vertical ? range.span : crossSpan} rx={2} />;
}
