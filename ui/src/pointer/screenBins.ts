import type { ScreenMark } from '../contract/locate.js';

/** Copy finite edges once. A displayed label and an opaque key carry no ordering guarantee. */
export function copyNumericBin(mark: ScreenMark): ScreenMark['numericBin'] {
  const edges = Object.getOwnPropertyDescriptor(mark, 'numericBin')?.value;
  if (!Array.isArray(edges) || edges.length !== 2) return;
  const lo = Object.getOwnPropertyDescriptor(edges, '0')?.value;
  const hi = Object.getOwnPropertyDescriptor(edges, '1')?.value;
  if (Number.isFinite(lo) && Number.isFinite(hi) && lo < hi) return [lo, hi];
}

/** The caller has checked the whole visible chart and copied the edges.
 * Keep the original mark index, even when the input is in a different order.
 * Empty bins participate in the overlap check but cannot win. */
export function highestOccupiedBin(rows: readonly ScreenMark[]): number | undefined {
  const bins = [];
  for (let index = 0; index < rows.length; index++) {
    const { numericBin, measure } = rows[index]!;
    if (!numericBin || measure < 0) return;
    bins.push({ index, lo: numericBin[0], hi: numericBin[1], measure });
  }
  bins.sort((a, b) => a.lo - b.lo);
  let end = -Infinity;
  let highest: number | undefined;
  for (const bin of bins) {
    if (bin.lo < end) return;
    if (bin.measure > 0) highest = bin.index;
    end = bin.hi;
  }
  return highest;
}
