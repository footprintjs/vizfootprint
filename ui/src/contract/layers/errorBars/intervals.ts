import type { RenderEncodings, RenderRow } from '../../types.js';
import { missingPosition } from '../../../charts/positions/missing.js';

import { countWords } from '../laws.js';

interface Interval {
  readonly x: number | string;
  readonly low: number;
  readonly high: number;
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Read both ends from one row. A missing half has no drawable range. */
export function intervalsOf(rows: readonly RenderRow[], encodings: RenderEncodings) {
  const { x, y, y2 } = encodings;
  const intervals: Interval[] = [];
  const warnings: string[] = [];
  if (x === undefined || y === undefined || y2 === undefined) {
    warnings.push('Bind x, y (lower bound) and y2 (upper bound) to draw vertical error bars.');
    return { intervals, warnings };
  }
  let invalid = 0;
  let reversed = 0;
  for (const row of rows) {
    const at = row[x];
    const low = row[y];
    const high = row[y2];
    if (missingPosition(at) || (!finite(at) && typeof at !== 'string') || !finite(low) || !finite(high)) invalid++;
    else if (high < low) reversed++;
    else intervals.push({ x: at, low, high });
  }
  if (invalid) warnings.push(`${countWords(invalid, 'One row', 'rows')} omitted because x is missing or invalid, or the bounds are not finite numbers.`);
  if (reversed) warnings.push(`${countWords(reversed, 'One row', 'rows')} omitted because the upper bound is below the lower bound.`);
  return { intervals, warnings };
}
