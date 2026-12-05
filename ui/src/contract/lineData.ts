import type { RenderRow } from './types.js';
import type { scaleKindOf } from 'vizfootprint/def';
import { boundField } from '../charts/binding.js';
import type { MarkDraw } from './markDraw.js';
import { lineCellIsNumber } from '../primitives/lineCell.js';
import { num } from './rowValues.js';

export function lineData(d: Pick<MarkDraw, 'rows' | 'encodings' | 'domain'>, scale: ReturnType<typeof scaleKindOf> | undefined) {
  const dateField = boundField(d.encodings, 'x', 'date');
  const valueField = boundField(d.encodings, 'y', 'value');
  const seriesField = d.encodings['color'];
  const onBand = d.domain.categories !== undefined || scale === 'categorical';
  // a NUMBER on x is a numeric run: the fold's own answer where the host folded one, the row's own
  // value type where it did not — read per ROW, so the chart's `xKindOf` stays the only thing that
  // decides which axis a mixed bag lands on
  const onNumber = (v: unknown): boolean => lineCellIsNumber(v, scale);
  // …and the number itself, or NaN for a cell holding nothing a number can be read from. NOT `num`,
  // which answers 0: a position is not a magnitude, and an unplaceable x drawn AT ZERO is a value the
  // row does not have. NaN is what the chart SKIPS (`runPositionOf`, its own never-guess law).
  const xNumber = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN);
  const xOf = (r: RenderRow): { category: string; cell: unknown } | { at: number } | { date: string; cell: unknown } => {
    const v = r[dateField];
    // A BAND'S LABEL IS `String(cell)` AND THE CLAUSE CARRIES THE CELL, so the row's own value rides
    // BESIDE the label it is drawn under (`VizLine`'s `BandLinePoint.cell` → `slotValues`, the one
    // owner): a band over a boolean column selects `true`, a band over a column of numbers selects
    // `63`. A band over a STRING column hands a cell identical to its label, which is what makes that
    // band byte-identical to the chart before the value ever travelled.
    if (onBand) return { category: String(v), cell: v };
    return onNumber(v) ? { at: xNumber(v) } : { date: String(v), cell: v };
  };
  const data = d.rows.map((r) => {
    const point = { ...xOf(r), value: num(r[valueField]) };
    if (seriesField === undefined) return { ...point, series: undefined };
    const cell = r[seriesField];
    return { ...point, series: String(cell), seriesValue: cell };
  });
  return { dateField, valueField, data };
}
