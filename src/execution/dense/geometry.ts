export interface DenseReading {
  readonly x: number;
  readonly y: number | null;
  readonly ordinal: number;
}

/** Validated plotting options, with sampling and budget defaults resolved. */
export interface DenseGeometry {
  readonly width: number;
  readonly height: number;
  readonly kind: 'line' | 'scatter';
  readonly sampling: 'none' | 'minmax' | 'lttb' | 'bucket-envelope' | 'm4' | 'm4-pixel';
  readonly budget: number;
  readonly left?: number;
  readonly right?: number;
}

export const INSET = 6;
export const span = (size: number) => size - 2 * INSET;

/** Pixel M4 reserves four positions per drawable column. Gaps can split a column. */
export function defaultDenseBudget(width: number, sampling: DenseGeometry['sampling']): number {
  return sampling === 'm4-pixel' ? 4 * span(width) : width;
}

/** Snapshot only the fields used by the job. A caller may edit its options between slices. */
export function checkDenseGeometry({ width, height, kind, budget, sampling, left, right }: DenseGeometry): DenseGeometry {
  if (![width, height].every(n => Number.isSafeInteger(n) && n >= 16 && n <= 8192)) {
    throw new RangeError('Expected integer drawing dimensions between 16 and 8192');
  }
  if (!Number.isSafeInteger(budget) || budget < 1) throw new RangeError('Invalid sample budget');
  if (!['none', 'minmax', 'lttb', 'bucket-envelope', 'm4', 'm4-pixel'].includes(sampling) ||
      (kind !== 'line' && !(kind === 'scatter' && sampling === 'none'))) {
    throw new TypeError('Expected line sampling or exact scatter');
  }
  // A caller may supply one valid target across modes. Pixel columns alone
  // determine the M4 reservation used by both the summary and worker buffers.
  if (sampling === 'm4-pixel') budget = defaultDenseBudget(width, sampling);
  if ((left !== undefined || right !== undefined) && (kind !== 'line' ||
    !Number.isFinite(left) || !Number.isFinite(right) || left! > right!)) {
    throw new RangeError('Expected inclusive finite x bounds for a line');
  }
  return { width, height, kind, budget, sampling, left, right };
}
