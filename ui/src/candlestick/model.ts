import { numberText } from '../primitives/amount.js';
import { roomyExtent } from '../primitives/scales.js';

export interface Candle {
  readonly period: string;
  readonly open: number | null;
  readonly high: number | null;
  readonly low: number | null;
  readonly close: number | null;
}

export const fields = ['open', 'high', 'low', 'close'] as const;
export type PriceField = (typeof fields)[number];
export type Quote = { readonly period: string } & Readonly<Record<PriceField, number>>;
export type Span = readonly [number, number];

// Read a plain record once. A getter, inherited value or absent cell is missing.
function cell(row: Candle, field: keyof Candle): unknown {
  return Object.getOwnPropertyDescriptor(row, field)?.value;
}

function price(row: Candle, field: PriceField): number {
  const value = cell(row, field);
  return typeof value === 'number' && Number.isFinite(value) ? value : NaN;
}

function quote(period: string, row: Candle, domain?: Span): Quote | undefined {
  const open = price(row, 'open'), close = price(row, 'close');
  const low = price(row, 'low'), high = price(row, 'high');
  if (!(low <= Math.min(open, close) && Math.max(open, close) <= high)) return;
  if (domain && (low < domain[0] || high > domain[1])) return;
  return { period, open, high, low, close };
}

/** Retain the slot of every gap. Never derive a wick from a partial reading. */
export function candles(data: readonly Candle[], domain?: Span) {
  const seen = new Set<string>();
  const slots: { period: string; quote?: Quote }[] = [];
  const ends: number[] = [];
  for (const row of data) {
    const name = row && cell(row, 'period');
    if (typeof name !== 'string' || !name.trim() || name.length > 150) {
      slots.push({ period: '—' });
      continue;
    }
    if (seen.has(name.trim())) return 'Duplicate periods. Each candle needs a unique period.';
    seen.add(name.trim());
    const entry = quote(name, row, domain);
    slots.push({ period: name, quote: entry });
    if (entry) ends.push(entry.low, entry.high);
  }
  const count = ends.length / 2;
  const y = domain ?? roomyExtent(ends, v => v, undefined);
  const span = y[1] - y[0];
  if (!Number.isFinite(y[0]) || !Number.isFinite(y[1]) || !Number.isFinite(span) || span <= 0)
    return 'The price domain must be finite and increasing.';
  if (!count) return 'No complete periods to show. ' + numberText(slots.length) + ' omitted.';
  return { slots, y, count, omitted: slots.length - count };
}
