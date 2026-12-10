/**
 * A COLUMN'S CELLS, BINNED — the whole of a histogram's binning in one place,
 * so a chart, an agent's tool and any headless host bin a column the same way
 * and none of them loads screen code to do it. `./bins.ts` owns the edges and
 * which bin a value is counted in; this file owns the step before it: which
 * domain the cells are binned on, where a cell stands on it, and why a cell is
 * in no bin.
 *
 * THE DOMAIN is read off every cell given: numbers, when any cell is a finite
 * number; else dates, when any cell names a moment (a valid `Date`, or text the
 * library's one reader of a date cell reads, `momentOf`); else numbers. Fixed
 * edges bring their own domain.
 *
 * WHERE A CELL STANDS: on a number domain, a finite number as it is; on a date
 * domain, text that names a moment as it is and a valid `Date` at its ISO
 * instant. Nothing is coerced: `'5'` on a number domain is not 5, `5` on a date
 * domain is not a date.
 *
 * WHY A CELL IS IN NO BIN, one reason each, in this order:
 *  - `noValue`: the cell is `null` or `undefined` (a row without the cell reads `undefined`);
 *  - `notANumber`: the domain cannot place it (not a finite number on a number domain, not a date on a date domain);
 *  - `outside`: it is placed, and falls in no bin (`binLocator`: past fixed edges).
 * The names are the ones a chart counts its undrawn rows under, so a chart hands the reason on as it is.
 */
import { binLocator, equalWidthBins, recountBins, type Bins, type EqualWidthBinsOptions } from './bins.js';
import { momentOf } from './rangeEnd.js';

/** Why a cell is in no bin. */
export type UnbinnedReason = 'noValue' | 'notANumber' | 'outside';

export interface BinCellsOptions extends EqualWidthBinsOptions {
  /** The bins, fixed: their edges and domain are kept (the crossfilter recompute). `buckets` is then not read. */
  readonly edges?: Bins;
}

/** The binning of a column's cells. */
export interface CellBins {
  /** The bins in edge order, counting the cells given (fixed edges are recounted over them). */
  readonly bins: Bins;
  /** The bin a cell is counted in (its index in `bins.bins`), or why it is in none. */
  readonly binOf: (cell: unknown) => number | UnbinnedReason;
}

/** A finite number, the only cell a number domain places. */
const isFiniteNumber = (cell: unknown): cell is number => typeof cell === 'number' && Number.isFinite(cell);

/** Where a cell stands on a date domain: text that names a moment as it is, a valid `Date` at its ISO instant, else `null`. */
function dateTextOf(cell: unknown): string | null {
  if (cell instanceof Date) return momentOf(cell) === null ? null : cell.toISOString();
  return typeof cell === 'string' && momentOf(cell) !== null ? cell : null;
}

/** The domain the cells decide. */
function domainOf(cells: readonly unknown[]): Bins['domain'] {
  let sawDate = false;
  for (const cell of cells) {
    if (isFiniteNumber(cell)) return 'number';
    if (!sawDate && dateTextOf(cell) !== null) sawDate = true;
  }
  return sawDate ? 'date' : 'number';
}

/**
 * Bin a column's cells: equal-width bins over the cells that stand on the domain (`buckets`, the
 * `equalWidthBins` default of 10 when absent), or the fixed `edges` recounted over them, and the one
 * question a host asks of each cell it draws or lists.
 */
export function binCells(cells: readonly unknown[], options: BinCellsOptions = {}): CellBins {
  const domain = options.edges?.domain ?? domainOf(cells);
  const place = (cell: unknown): number | string | null => (domain === 'number' ? (isFiniteNumber(cell) ? cell : null) : dateTextOf(cell));
  const placed = cells.flatMap((cell) => {
    const at = place(cell);
    return at === null ? [] : [at];
  });
  const bins = options.edges === undefined ? equalWidthBins(placed, options.buckets === undefined ? {} : { buckets: options.buckets }) : recountBins(options.edges, placed);
  const locate = binLocator(bins);
  return {
    bins,
    binOf: (cell) => {
      if (cell === null || cell === undefined) return 'noValue';
      const at = place(cell);
      if (at === null) return 'notANumber';
      return locate(at) ?? 'outside';
    },
  };
}
