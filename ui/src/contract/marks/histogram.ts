/**
 * A HISTOGRAM: equal-width bins over the x column, each counting the kept rows
 * that fall in it and listing them.
 *
 * WHICH BIN A ROW IS COUNTED IN is the record library's (`vizfootprint/data` ·
 * `binLocator`): d3-array's `bin` rule, `[x0, x1)` and the last bin
 * `[x0, x1]`. The same owner counts `equalWidthBins` and `recountBins`, so a
 * bin's listed rows equal its count. What a PRESSED bin selects is not that
 * rule yet: the chart lands `[x0, x1]` and the session keeps both ends, so a
 * row on the bin's upper inside edge is selected though the next bin counts it
 * (the known limit, `../../../../src/data/bins.ts`).
 *
 * THE EDGES ARE READ OFF ALL THE ROWS, kept or not, unless the caller fixes
 * them: a filter repaints the bins and leaves the axis where it was, which is
 * the crossfilter recompute `recountBins` was written for.
 *
 * THE DOMAIN. Numbers, when the column holds a finite number anywhere; else
 * dates, when it holds a date: a valid `Date` (placed at its ISO instant) or
 * an ISO date that exists (`dateTextOf`, the rule the line door shares; the
 * locate port's rule for text); else numbers. A cell of the other kind, or an
 * invalid `Date`, is not placed (`notANumber`), never coerced: `'5'` on a
 * number axis is not 5.
 */
import { binLocator, equalWidthBins, type Bins } from 'vizfootprint/data';
import type { HistogramBinDatum } from '../../charts/histogramBins.js';
import { boundField } from '../../charts/binding.js';
import type { RenderRow } from '../types.js';
import type { MarksInput, PreparedMarks } from './types.js';
import { dateTextOf, isFiniteNumber, isNoValue, readerOf, tally, walkOf, type Read } from './walk.js';

export interface HistogramMarksInput extends MarksInput {
  /** How many equal-width bins (`equalWidthBins`' own default, 10, when absent). Ignored when `edges` is given. */
  readonly buckets?: number;
  /** The bins, fixed: their edges and domain are kept, and a kept row past them is counted `outside`. Their counts are not read. */
  readonly edges?: Bins;
}

/** The domain the column's cells decide, read off every row. */
function domainOf(rows: MarksInput['rows'], read: Read): Bins['domain'] {
  let sawDate = false;
  for (const row of rows) {
    const cell = read(row);
    if (isFiniteNumber(cell)) return 'number';
    if (!sawDate && dateTextOf(cell) !== null) sawDate = true;
  }
  return sawDate ? 'date' : 'number';
}

/** The histogram's prepared marks: one `HistogramBinDatum` a bin, its count the rows it lists. */
export function histogramMarks(input: HistogramMarksInput): PreparedMarks<HistogramBinDatum> {
  const read = readerOf(boundField(input.encodings, 'x', 'value'));
  const domain = input.edges?.domain ?? domainOf(input.rows, read);
  // where a cell stands on the domain, or null when it cannot be placed there
  const place = (cell: unknown): number | string | null => (domain === 'number' ? (isFiniteNumber(cell) ? cell : null) : dateTextOf(cell));
  const bins = input.edges ?? equalWidthBins(input.rows.flatMap((row) => {
    const at = place(read(row));
    return at === null ? [] : [at];
  }), input.buckets === undefined ? {} : { buckets: input.buckets });
  const binOf = binLocator(bins);
  const members = bins.bins.map((): (string | undefined)[] => []);
  const { keep, idOf } = walkOf(input);
  const count = tally();
  for (const row of input.rows) {
    if (!keep(row)) {
      count.skip('filtered');
      continue;
    }
    const cell = read(row);
    const placed = place(cell);
    if (isNoValue(cell)) count.skip('noValue');
    else if (placed === null) count.skip('notANumber');
    else {
      const at = binOf(placed);
      if (at === null) count.skip('outside');
      else {
        members[at]!.push(idOf(row));
        count.draw();
      }
    }
  }
  const marks = bins.bins.map((b, i): HistogramBinDatum => ({ x0: b.x0, x1: b.x1, count: members[i]!.length, rowIds: members[i]! }));
  return { marks, drawn: count.drawn(), undrawn: count.undrawn() };
}

/**
 * The bins as the histogram RENDERER takes its rows (`histogramRenderer`):
 * each bin already carries `x0`, `x1`, `count` and `rowIds`, the renderer's
 * default fields, so this is the same bins typed as rows.
 */
export function histogramRows(marks: readonly HistogramBinDatum[]): RenderRow[] {
  return marks.map((m) => ({ ...m }));
}
