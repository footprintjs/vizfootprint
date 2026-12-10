import type { RenderRow } from './types.js';
import type { scaleKindOf } from 'vizfootprint/def';
import { boundField } from '../charts/binding.js';
import type { MarkDraw } from './markDraw.js';
import { lineCellIsNumber, lineNumberOf } from '../primitives/lineCell.js';
import { perRows } from './rowData.js';
import { cellOf, num } from './rowValues.js';
import { dateTextOf, isNoValue } from './marks/walk.js';
import { slotName } from '../primitives/slotValues.js';
import { rowIdOf } from '../charts/hover/index.js';

/** `idField`: the row field carrying a row's id, so a point can take part in the contract's `hover` (`../charts/hover`); a row without one names no row. */
export function lineData(d: Pick<MarkDraw, 'rows' | 'encodings' | 'domain' | 'callbacks' | 'layerId'>, scale: ReturnType<typeof scaleKindOf> | undefined, idField = 'id') {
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
  const xOf = (r: RenderRow): { category: string; cell: unknown } | { at: number } | { date: string; cell: unknown } => {
    const v = cellOf(r, dateField);
    // A BAND'S LABEL IS `slotName(cell)` (`String(cell)`) AND THE CLAUSE CARRIES THE CELL, so the row's own value rides
    // BESIDE the label it is drawn under (`VizLine`'s `BandLinePoint.cell` → `slotValues`, the one
    // owner): a band over a boolean column selects `true`, a band over a column of numbers selects
    // `63`. A band over a STRING column hands a cell identical to its label, which is what makes that
    // band byte-identical to the chart before the value ever travelled.
    if (onBand) return { category: slotName(v), cell: v };
    // a DATE is the text the line places it by (`dateTextOf`, the line door's own rule: a `Date` as its ISO
    // instant, never `String(date)`, the machine's local words); a cell that names no moment keeps its own
    // text, so the chart counts it among the values it cannot place as a date and says so. A MISSING cell
    // (`isNoValue`, the doors' own rule) is no text at all: the chart counts it as having no value to draw,
    // as the line and histogram doors do, never as a date it cannot read ("null")
    if (onNumber(v)) return { at: lineNumberOf(v) };
    return { date: isNoValue(v) ? '' : (dateTextOf(v) ?? String(v)), cell: v };
  };
  // one point a row, derived again only when the rows read differently (`perRows`): a host update that brings
  // the same rows (a hover, a selection) hands the chart the same data, so it keeps the marks it drew
  const fields = [dateField, valueField, idField, ...(seriesField === undefined ? [] : [seriesField])];
  const reading = JSON.stringify([dateField, valueField, idField, seriesField ?? null, onBand, scale ?? null]);
  const data = perRows({ owner: d.callbacks, mark: `line ${d.layerId ?? ''}`, reading, rows: d.rows, fields }, () => d.rows.map((r) => {
    // one row, listed even when it has no id: a row with none still counts, so its point is never "all hovered"
    const point = { ...xOf(r), value: num(cellOf(r, valueField)), rowIds: [rowIdOf(cellOf(r, idField))] };
    if (seriesField === undefined) return { ...point, series: undefined };
    const cell = cellOf(r, seriesField);
    return { ...point, series: String(cell), seriesValue: cell };
  }));
  return { dateField, valueField, data };
}
