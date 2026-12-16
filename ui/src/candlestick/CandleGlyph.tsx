import { useMemo } from 'react';
import type { useCustomChart } from '../chartContext/useCustomChart.js';
import { numberText, withUnit } from '../primitives/amount.js';
import { keyActivates } from '../primitives/pointSelect.js';
import type { LinearScale } from '../primitives/scales.js';
import { fields, type PriceField, type Quote } from './model.js';

type Refs = ReturnType<typeof useCustomChart>;

interface CandleGlyphProps {
  quote: Quote;
  unit: string;
  x: number;
  step: number;
  y: LinearScale;
  selected: boolean;
  onSelect?: (period: string | null) => void;
  refs: Refs;
}

// Place the open and close outside the body, the high and low on opposite
// sides of the wick. Even a completely flat candle has four distinct targets.
function Tick({ field, quote, refs, selected, y, half }:
  Pick<CandleGlyphProps, 'quote' | 'refs' | 'selected' | 'y'> & { field: PriceField; half: number }) {
  const label = quote.period + ' · ' + field;
  const measure = quote[field];
  const ref = useMemo(() => refs?.mark({
    key: label, label, measure, outline: selected ? 'selected' : 'none',
  }), [refs, label, measure, selected]);
  const start = { open: -1.8, high: -0.8, low: 0, close: 1 }[field] * half;
  return <rect data-field={field} ref={ref} x={start} y={y(measure) - 1.5}
    width={half * .8} height={3} rx={.5} fill="currentColor" />;
}

const ink = {
  up: 'var(--vzf-ok-deep, currentColor)',
  down: 'var(--vzf-danger-deep, currentColor)',
  flat: 'var(--vzf-ink-soft, currentColor)',
};

export function CandleGlyph({ quote, unit, x, step, y, selected, onSelect, refs }: CandleGlyphProps) {
  const { period, open, close, high, low } = quote;
  const words = period + ' · ' + withUnit(fields.map(key => key + ' ' + numberText(quote[key])).join(', '), unit);
  const direction = close === open ? 'flat' : close > open ? 'up' : 'down';
  const activate = () => onSelect!(selected ? null : period);
  const controls = onSelect ? {
    role: 'button', tabIndex: 0, cursor: 'pointer', 'aria-pressed': selected,
    onClick: activate, onKeyDown: keyActivates(activate),
  } : { role: 'img' };
  const half = Math.min(15, step * .22);
  const top = y(Math.max(open, close)), bottom = y(Math.min(open, close));
  return <g {...controls} data-period={period} data-direction={direction}
    aria-label={words} transform={`translate(${x} 0)`} color={ink[direction]}>
    <title>{words}</title>
    <rect x={-step / 2 + 2} width={step - 4} height={y.range[0]} rx={5} fill="transparent"
      stroke={selected ? 'var(--vzf-brand-deep, currentColor)' : 'none'} strokeWidth={2}/>
    <path d={`M0 ${y(high)}V${top}M0 ${bottom}V${y(low)}`} stroke="currentColor" strokeWidth={2}/>
    {direction === 'flat'
      ? <line x1={-half} x2={half} y1={top} y2={top} stroke="currentColor" strokeWidth={2}/>
      : <rect x={-half} width={2 * half} y={top} height={bottom - top}
          fill={direction === 'up' ? 'var(--vzf-surface, none)' : 'currentColor'} stroke="currentColor" strokeWidth={2}/>}
    {fields.map(field => <Tick key={field} {...{ field, quote, refs, selected, y, half }} />)}
  </g>;
}
