import type { Painter } from './ink.js';
import type { DensePlot } from 'vizfootprint/dense';

/** A private, transferable copy. No source values, IDs, functions or React objects. */
export interface Drawing {
  readonly width: number;
  readonly height: number;
  readonly kind: DensePlot['kind'];
  readonly xy: Float64Array;
  readonly starts: Uint32Array;
}

/** Keep subpaths identical across SVG, both 2D painters and WebGL. */
export function forRuns(plot: DensePlot | Drawing, draw: (start: number, length: number, dots: boolean) => void) {
  const count = 'xy' in plot ? plot.xy.length / 2 : plot.points.length;
  plot.starts.forEach((start, i) => {
    const length = (plot.starts[i + 1] ?? count) - start;
    draw(start, length, plot.kind === 'scatter' || length === 1);
  });
}

/** Build each path once. On the main thread, keep using the original points directly. */
export function pathPainter(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null,
  plot: DensePlot | Drawing): Painter | undefined {
  if (!ctx || typeof Path2D === 'undefined') return;
  const dots = new Path2D(), lines = new Path2D();
  function add(x: number, y: number, first: boolean, round: boolean) {
    if (round) {
      dots.moveTo(x + 2, y);
      dots.arc(x, y, 2, 0, 2 * Math.PI);
    } else if (first) lines.moveTo(x, y);
    else lines.lineTo(x, y);
  }
  const draw = 'xy' in plot
    ? (i: number, first: boolean, round: boolean) => add(plot.xy[2 * i]!, plot.xy[2 * i + 1]!, first, round)
    : (i: number, first: boolean, round: boolean) => add(plot.points[i]!.x, plot.points[i]!.y, first, round);
  forRuns(plot, (start, length, round) => {
    for (let i = start; i < start + length; i++) draw(i, i === start, round);
  });
  return {
    paint(color) {
      try {
        ctx.clearRect(0, 0, plot.width, plot.height);
        ctx.strokeStyle = ctx.fillStyle = color;
        ctx.stroke(lines);
        ctx.fill(dots);
        return true;
      } catch {
        return false;
      }
    },
  };
}
