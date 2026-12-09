import type { ScatterDatum } from '../VizScatter.js';
import type { RenderRow } from '../../contract/types.js';
import { placeCaptions, type PlotBox } from './layout.js';

export { DOT_RADIUS } from './layout.js';

function labelText(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

/** What each point is called: its source value on `field`, or `undefined` where the row names none. No selection changes it. */
export function labelTexts(data: readonly ScatterDatum[], field: string): (string | undefined)[] {
  return data.map(d => labelText(d.row && Object.hasOwn(d.row, field) ? d.row[field] : undefined));
}

/** The accessible name keeps the source value even where the inline caption cannot fit. */
export function scatterLabels(data: readonly ScatterDatum[], field: string, x: (v: number) => number, y: (v: number) => number,
  plot: PlotBox, keep: ((row: RenderRow) => boolean) | null) {
  const texts = labelTexts(data, field);
  const points = data.map((d, i) => ({
    x: x(d.x), y: y(d.y), text: texts[i], kept: keep && d.row ? keep(d.row) : true,
  }));
  const captions = placeCaptions(points, plot);
  return points.map(({ text, kept }, i) => ({ text, kept, caption: captions[i] }));
}
