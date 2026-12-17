import { brushRelease } from 'vizfootprint/selection';
import { svgPoint } from './svgPoint.js';

type PlotAxis = { readonly axis: 'x' | 'y'; readonly min: number; readonly max: number };
type BrushPointer = Parameters<typeof svgPoint>[0];

/** Read the current screen transform once and clamp just the axes this brush measures. */
export function brushPoint(ev: BrushPointer, axes: readonly PlotAxis[]): readonly number[] | null {
  const point = svgPoint(ev);
  if (axes.some(({ axis }) => !Number.isFinite(point[axis]))) return null;
  return axes.map(({ axis, min, max }) => Math.max(min, Math.min(max, point[axis])));
}

export function releaseOnPlot(
  ev: BrushPointer,
  axes: readonly PlotAxis[],
  drag: { readonly start: readonly number[]; readonly draws: boolean },
) {
  return brushRelease(drag.start, brushPoint(ev, axes), { draws: drag.draws });
}
