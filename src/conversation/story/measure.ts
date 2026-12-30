import type { AnnualPoint, AnnualSeries, StoryInput, StoryMark } from './types.js';

export function finite(value: number): number | null {
  return Number.isFinite(value) ? value : null;
}

// A difference below the precision used in the text cannot support a winner.
export function shown(value: number): number {
  return Number(value.toFixed(2));
}

export function change(a: AnnualPoint, b: AnnualPoint): number | null {
  if (a.value === null || b.value === null || a.value === 0 || a.year === b.year) return null;
  return finite(100 * (b.value - a.value) / a.value);
}

function adjusted(item: AnnualSeries, input: StoryInput, row: AnnualPoint, i: number) {
  const { base, scale } = item.rate!;
  const denominator = input.series.find(s => s.id === base)!.rows[i]!;
  const quotient = row.value !== null && denominator.value !== null && denominator.value > 0
    ? finite(row.value * scale / denominator.value) : null;
  // A positive observation cannot support a zero rate, even below machine precision.
  const value = quotient === 0 && row.value !== 0 ? null : quotient;
  return {
    year: row.year, value, ids: value === null ? [] : [...new Set([...row.ids, ...denominator.ids])],
    inputs: { numerator: row.value, denominator: denominator.value, scale },
  };
}

export function measure(item: AnnualSeries, input: StoryInput, useRate: boolean) {
  const points = useRate ? item.rows.map((r, i) => adjusted(item, input, r, i)) : item.rows;
  const key = item.id + (useRate ? '-rate' : '-total');
  const unit = useRate ? item.rate!.unit : item.unit;
  const mark = (r: AnnualPoint): StoryMark => ({
    key: key + '-' + r.year, series: item.id, label: item.title, ...r,
  });
  const marks = points.map(mark);
  const first = marks[0]!, last = marks[marks.length - 1]!;
  const prior = !useRate && input.from !== input.to && item.prior?.value != null ? mark(item.prior) : undefined;
  const value = change(first, last);
  const bar = {
    key: key + '-change', series: item.id, label: item.title, year: last.year, value,
    ids: value === null ? [] : [...new Set([...first.ids, ...last.ids])],
  };
  return { item, key, unit, first, last, prior, marks, bar, useRate };
}

export type Measure = ReturnType<typeof measure>;
