import { useMemo } from 'react';
import type { useCustomChart } from '../chartContext/useCustomChart.js';
import { observeRecord } from '../charts/recordRef.js';
import { amountText } from '../primitives/amount.js';
import { keyActivates } from '../primitives/pointSelect.js';
import type { LinearScale } from '../primitives/scales.js';
import type { Observation } from './model.js';
import type { Series } from './parts.js';

interface Props {
  series: Series;
  datum: Observation;
  x: LinearScale;
  y: number;
  refs: ReturnType<typeof useCustomChart>;
}

/** A stem, its label and its endpoint are one observation. Only the endpoint
 * (or the body of a bar) participates in the screen reader's hit test. */
export function ObservationMark({ series, datum, x, y, refs }: Props) {
  const { layer, target, stem } = series;
  const { label, value, key } = datum;
  const { selectedKey, onSelect, recordRef, unit } = layer;
  const selected = selectedKey === key;
  const read = useMemo(() => refs?.mark({
    key: JSON.stringify(key), label, measure: value, outline: selected ? 'selected' : 'none',
  }), [refs, key, label, value, selected]);
  const activate = () => onSelect!(selected ? null : key);
  const controls = onSelect ? {
    role: 'button', tabIndex: 0, 'aria-pressed': selected, onClick: activate,
    onKeyDown: keyActivates(activate),
  } : { role: 'img' };
  const end = x(value);
  const words = label + ' · ' + amountText(value, unit);
  return <g {...controls} aria-label={words} transform={`translate(0 ${y})`}
    color={selected ? 'var(--vzf-brand-deep, currentColor)' : 'var(--vzf-brand, currentColor)'}>
    <title>{words}</title>
    <rect x={x.range[0]-10} y={-12} width={x.range[1]-x.range[0]+20} height={24}
      fill="transparent" stroke={selected ? 'currentColor' : 'none'} rx={4} />
    {stem !== undefined && <line x1={x(stem)} x2={end} stroke="currentColor" strokeWidth={2}/>}
    {observeRecord({ read, preview: recordRef?.(key), value, band: true, draw: ref =>
      target === 'dot' ? <circle ref={ref} cx={end} r={6} fill="currentColor"/> :
      target === 'bar' ? <rect ref={ref} x={value === 0 ? end-1 : Math.min(x(0), end)}
        y={-6} height={12} width={value === 0 ? 2 : Math.abs(end-x(0))} fill="currentColor"/> :
      <g ref={ref} transform={`translate(${end} 0)`}>{target.children({ label, value, selected })}</g>
    })}
  </g>;
}
