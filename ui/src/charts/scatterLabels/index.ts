import type { ScatterDatum } from '../VizScatter.js';
import type { RenderRow } from '../../contract/types.js';
import { placeCaptions, type PlotBox } from './layout.js';

export { DOT_RADIUS } from './layout.js';

function labelText(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

/** The accessible name keeps the source value even where the inline caption cannot fit. */
export function scatterLabels(data: readonly ScatterDatum[], field: string, x: (v: number) => number, y: (v: number) => number,
  plot: PlotBox, keep: ((row: RenderRow) => boolean) | null) {
  const points = data.map(d => ({
    x: x(d.x), y: y(d.y), text: labelText(d.row && Object.hasOwn(d.row, field) ? d.row[field] : undefined), kept: keep && d.row ? keep(d.row) : true,
  }));
  const captions = placeCaptions(points, plot);
  return points.map(({ text, kept }, i) => ({ text, kept, caption: captions[i] }));
}
