import { pearson } from '../analysis/stats.js';
import type { CorrelationCell } from './model.js';

type Measurement = number | undefined;
type PairReading = Pick<CorrelationCell, 'n' | 'omitted' | 'r' | 'reason'>;

// Positive translation and scaling preserve r. Do both before calculating
// means and products to protect small deviations around a large common level
// and avoid turning a finite covariance divided by an infinite norm into 0.
function normalize(values: number[]): 'constant' | 'numeric-range' | undefined {
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  if (low === high) return 'constant';
  const span = high - low;
  if (!Number.isFinite(span)) return 'numeric-range';
  for (let i = 0; i < values.length; i++) values[i] = (values[i]! - low) / span;
  return undefined;
}

function pair(rows: readonly (readonly Measurement[])[], x: number, y: number): PairReading {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const row of rows) {
    const a = row[x];
    const b = row[y];
    if (a !== undefined && b !== undefined) {
      xs.push(a);
      ys.push(b);
    }
  }
  const counts = { n: xs.length, omitted: rows.length - xs.length };
  // The chart requires three pairs even for a purely descriptive reading.
  // Two distinct points always lie on a line. This makes no significance claim.
  if (xs.length < 3) return { ...counts, r: null, reason: 'too-few-pairs' };
  const reason = normalize(xs) ?? normalize(ys);
  if (reason) return { ...counts, r: null, reason };
  return { ...counts, r: pearson(xs, ys).r };
}

/** Compute one triangle once. Neither a blank cell nor a constant diagonal is zero correlation. */
export function matrix(rows: readonly (readonly Measurement[])[], size: number) {
  const omitted = rows.filter(row => row.filter(value => value !== undefined).length < 2).length;
  const cells: CorrelationCell[] = new Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = y; x < size; x++) {
      const reading = pair(rows, x, y);
      cells[y * size + x] = { x, y, ...reading };
      cells[x * size + y] = { x: y, y: x, ...reading };
    }
  }
  return { omitted, cells };
}
