/**
 * A LINE: points on x with their y, one a kept row, or one a bucket of x
 * summing y (`combine: 'sum'`).
 *
 * WHERE A POINT STANDS is the line's own three arms (`LinePoint`): on a RUN, a
 * number stays a number (`at`), and a valid `Date` or an ISO date that exists is its text (`date`, `dateTextOf`, the rule the
 * histogram door shares); on a BAND
 * (`x: 'band'`), the point sits in its cell's slot (`category`, named by
 * `slotName`, with the cell beside it). On a run, a cell that is neither a
 * finite number nor a date cannot be placed, and is counted, never drawn at
 * zero. A y that is not a finite number is not a zero either.
 *
 * Unsummed, the points are the rows in their order and the chart orders them
 * by x (its own per-x mean applies, as it does to a renderer's rows). Summed,
 * each bucket is one point listing every row it sums, numbers in numeric
 * order (10 after 9), dates in the order of their text (which is time order
 * for ISO-8601), and bands in the order the rows first hold them.
 */
import type { LinePoint } from '../../charts/VizLine.js';
import { boundField } from '../../charts/binding.js';
import { slotName } from '../../primitives/slotValues.js';
import type { MarksInput, PreparedMarks } from './types.js';
import { dateTextOf, isFiniteNumber, isNoValue, readerOf, tally, walkOf } from './walk.js';

export interface LineMarksInput extends MarksInput {
  /** How x is placed: on a run of numbers or dates (the default), or on a band of categories. */
  readonly x?: 'run' | 'band';
  /** `'sum'`: one point a bucket of x (and series), its value the sum of y over the bucket's rows. Absent: one point a row. */
  readonly combine?: 'sum';
}

type XPart = { readonly at: number } | { readonly date: string; readonly cell?: unknown } | { readonly category: string; readonly cell: unknown };

/** Where a cell stands on x, or `null` when a run cannot place it. */
function placeX(cell: unknown, band: boolean): XPart | null {
  if (band) return { category: slotName(cell), cell };
  if (isFiniteNumber(cell)) return { at: cell };
  const date = dateTextOf(cell);
  if (date === null) return null;
  // a Date keeps its cell beside its text, for the clause; a string is its own text
  return typeof cell === 'string' ? { date } : { date, cell };
}

/** A bucket's key: which arm, and its position in that arm's own vocabulary. */
const keyOf = (x: XPart): string => ('at' in x ? `n${String(x.at)}` : 'date' in x ? `d${x.date}` : `c${x.category}`);

/** The order of summed buckets: numbers by number, then dates by their text; bands keep the order they came in. */
function byX(a: XPart, b: XPart): number {
  if ('at' in a && 'at' in b) return a.at - b.at;
  if ('date' in a && 'date' in b) return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  // a run holds only numbers and dates (a band is never sorted): a number comes first
  return 'at' in a ? -1 : 1;
}

/** The line's prepared marks: `LinePoint`s, one a row or one a bucket. */
export function lineMarks(input: LineMarksInput): PreparedMarks<LinePoint> {
  const x = readerOf(boundField(input.encodings, 'x', 'date'));
  const y = readerOf(boundField(input.encodings, 'y', 'value'));
  const seriesField = input.encodings['color'];
  const series = seriesField === undefined ? undefined : readerOf(seriesField);
  const band = input.x === 'band';
  const { keep, idOf } = walkOf(input);
  const count = tally();
  const buckets = new Map<string, { readonly x: XPart; readonly series: unknown; value: number; readonly rowIds: (string | undefined)[] }>();
  const marks: LinePoint[] = [];
  const seriesPart = (cell: unknown): { readonly series?: string; readonly seriesValue?: unknown } => (series === undefined ? {} : { series: String(cell), seriesValue: cell });
  for (const row of input.rows) {
    if (!keep(row)) {
      count.skip('filtered');
      continue;
    }
    const cx = x(row);
    const cy = y(row);
    if (isNoValue(cx) || isNoValue(cy)) {
      count.skip('noValue');
      continue;
    }
    const at = placeX(cx, band);
    if (at === null || !isFiniteNumber(cy)) {
      count.skip('notANumber');
      continue;
    }
    count.draw();
    const cs = series?.(row);
    if (input.combine !== 'sum') {
      marks.push({ ...at, value: cy, rowIds: [idOf(row)], ...seriesPart(cs) });
      continue;
    }
    const key = series === undefined ? keyOf(at) : `${keyOf(at)}\u0000${String(cs)}`;
    const held = buckets.get(key);
    if (held === undefined) buckets.set(key, { x: at, series: cs, value: cy, rowIds: [idOf(row)] });
    else {
      held.value += cy;
      held.rowIds.push(idOf(row));
    }
  }
  if (input.combine === 'sum') {
    const ordered = [...buckets.values()];
    if (!band) ordered.sort((a, b) => byX(a.x, b.x));
    for (const b of ordered) marks.push({ ...b.x, value: b.value, rowIds: b.rowIds, ...seriesPart(b.series) });
  }
  return { marks, drawn: count.drawn(), undrawn: count.undrawn() };
}
