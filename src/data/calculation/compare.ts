import { invalid } from '../profile/validate.js';
import type { MeasureQuery, MeasureResult } from './types.js';
import { validateMeasureResult } from './validate.js';

export interface MeasureComparison {
  readonly current: MeasureResult;
  readonly baseline: MeasureResult;
  readonly kind: 'peer' | 'history';
  /** Current minus baseline, in the original unit. */
  readonly difference: number | null;
  /** Current divided by baseline, including the sign. */
  readonly ratio: number | null;
  /** Relative to a positive baseline only. */
  readonly percentChange: number | null;
  readonly reason: 'missing-value' | 'zero-baseline' | 'negative-baseline' | null;
}

function scope(a: MeasureQuery, b: MeasureQuery): MeasureComparison['kind'] {
  if (a.source.id !== b.source.id || a.field !== b.field || a.unit !== b.unit ||
      a.grain !== b.grain || a.statistic !== b.statistic) invalid('Expected two readings of the same metric');
  const now = a.window, then = b.window;
  if (a.selectionRef !== b.selectionRef) {
    if (a.source.version !== b.source.version || now?.startMs !== then?.startMs || now?.endMs !== then?.endMs) {
      invalid('Peer comparisons require the same snapshot and time window');
    }
    return 'peer';
  }
  if (!now || !then || now.startMs < then.endMs || now.endMs - now.startMs !== then.endMs - then.startMs) {
    invalid('History requires an earlier baseline and equal, non-overlapping windows');
  }
  return 'history';
}

// Align the decimal readings actually exchanged over JSON, including exponents.
function decimal(value: number) {
  const [mantissa, exponent] = value.toExponential().split('e');
  const digits = mantissa!.replace('.', '');
  return { coefficient: BigInt(digits), power: Number(exponent) - (mantissa!.split('.')[1]?.length ?? 0) };
}

function finite(value: number, nonzero: boolean): number {
  if (!Number.isFinite(value) || (nonzero && value === 0)) invalid('Comparison outside the supported numeric range');
  return value;
}

// Every binary64 rounding boundary is a multiple of 2^-1075. Retain that
// many decimal places plus one sticky digit to distinguish exact halfway ties.
function divide(numerator: bigint, denominator: bigint): number {
  const scaled = numerator * 10n ** 1075n;
  const digits = scaled / denominator;
  const tail = scaled % denominator === 0n ? '0' : '1';
  return finite(Number(`${digits}${tail}e-1076`), numerator !== 0n);
}

/** Compare validated observations. A change alone establishes no anomaly or cause. */
export function compareMeasures(current: MeasureResult, baseline: MeasureResult): MeasureComparison {
  current = validateMeasureResult(current);
  baseline = validateMeasureResult(baseline);
  const pair = { current, baseline, kind: scope(current.query, baseline.query) };
  if (current.value === null || baseline.value === null) {
    return Object.freeze({ ...pair, difference: null, ratio: null, percentChange: null, reason: 'missing-value' });
  }
  const a = decimal(current.value), b = decimal(baseline.value);
  const power = Math.min(a.power, b.power);
  const x = a.coefficient * 10n ** BigInt(a.power - power);
  const y = b.coefficient * 10n ** BigInt(b.power - power);
  const delta = x - y;
  const difference = finite(Number(`${delta}e${power}`), delta !== 0n);
  if (y === 0n) return Object.freeze({ ...pair, difference, ratio: null, percentChange: null, reason: 'zero-baseline' });
  const ratio = divide(x, y);
  if (y < 0n) return Object.freeze({ ...pair, difference, ratio, percentChange: null, reason: 'negative-baseline' });
  return Object.freeze({ ...pair, difference, ratio, percentChange: divide(delta * 100n, y), reason: null });
}
