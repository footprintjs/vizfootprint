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
 * THE BINNING IS THE RECORD LIBRARY'S, every step (`vizfootprint/data` ·
 * `binCells`): the domain the cells decide, where a cell stands on it, the
 * edges, and why a row is in no bin (`noValue`, `notANumber`, `outside`, the
 * names this door counts undrawn rows under). This door adds only what a
 * chart has and the library does not: which rows a selection keeps
 * (`filtered`) and each row's id.
 *
 * THE EDGES ARE READ OFF ALL THE ROWS, kept or not, unless the caller fixes
 * them: a filter repaints the bins and leaves the axis where it was, which is
 * the crossfilter recompute `recountBins` was written for.
 */
import { binCells, type Bins } from 'vizfootprint/data';
import type { HistogramBinDatum } from '../../charts/histogramBins.js';
import { boundField } from '../../charts/binding.js';
import type { RenderRow } from '../types.js';
import type { MarksInput, PreparedMarks } from './types.js';
import { readerOf, tally, walkOf } from './walk.js';

export interface HistogramMarksInput extends MarksInput {
  /** How many equal-width bins (`equalWidthBins`' own default, 10, when absent). Ignored when `edges` is given. */
  readonly buckets?: number;
  /** The bins, fixed: their edges and domain are kept, and a kept row past them is counted `outside`. Their counts are not read. */
  readonly edges?: Bins;
}

/** The histogram's prepared marks: one `HistogramBinDatum` a bin, its count the rows it lists. */
export function histogramMarks(input: HistogramMarksInput): PreparedMarks<HistogramBinDatum> {
  const read = readerOf(boundField(input.encodings, 'x', 'value'));
  // the binning is the record library's, every step of it (`binCells`): the domain, the edges off every row, and why a row is in no bin
  const { bins, binOf } = binCells(input.rows.map(read), { ...(input.buckets === undefined ? {} : { buckets: input.buckets }), ...(input.edges === undefined ? {} : { edges: input.edges }) });
  const members = bins.bins.map((): (string | undefined)[] => []);
  const { keep, idOf } = walkOf(input);
  const count = tally();
  for (const row of input.rows) {
    if (!keep(row)) {
      count.skip('filtered');
      continue;
    }
    const at = binOf(read(row));
    if (typeof at === 'number') {
      members[at]!.push(idOf(row));
      count.draw();
    } else count.skip(at);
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
