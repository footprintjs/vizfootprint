import { createContext, useContext, type ReactElement } from 'react';
import type { YTarget } from 'vizfootprint/def';

import { logTickLabel, placeable, roundAxisThatFits, type LabelEdges, type ScaleKind } from './scales.js';

type FormatValue = (value: number) => string;

/** A merged guide owns its number format even when a different mark draws the reference. */
export const FrameYFormat = createContext<FormatValue | undefined>(undefined);
export function useFrameYFormat(): FormatValue | undefined {
  return useContext(FrameYFormat);
}

export function yNumberFormat(domain: readonly [number, number], place: (v: number) => number, tickCount: number, kind?: ScaleKind): FormatValue {
  return axisNumberFormat(domain, place, tickCount, 'height', kind);
}

/**
 * HOW A VALUE BETWEEN AN AXIS'S TICKS IS WRITTEN: in the ticks' own way (their unit — k, M, B, T — and
 * their decimals), with as many more digits as the value needs to read back as itself, so two different
 * values never read alike (`roundAxisThatFits · format`); on a logarithmic axis, its tick words or the
 * value in full. The run is the one the axis's ticks were chosen from (same domain, count and edges).
 */
export function axisNumberFormat(domain: readonly [number, number], place: (v: number) => number, tickCount: number, along: 'width' | 'height', kind?: ScaleKind, edges?: LabelEdges): FormatValue {
  return kind === 'log' ? logReferenceLabel : roundAxisThatFits(domain[0], domain[1], tickCount, place, along, edges).format;
}

/** Include only target endpoints that can be drawn on this inferred scale. */
export function withYTarget(span: readonly [number, number], target: YTarget | undefined, kind?: ScaleKind | 'count'): readonly [number, number] {
  if (target === undefined) return span;
  let [lo, hi] = span;
  const ends = target.value === undefined ? target.range : [target.value];
  for (const value of ends) {
    if (kind === 'count' ? value < 0 : !placeable(kind, value)) continue;
    lo = Math.min(lo, value);
    hi = Math.max(hi, value);
  }
  return [lo, hi];
}

export interface TargetDrawing {
  readonly words: string;
  readonly mark?: ReactElement;
}

/** Use the mark's actual scale. Clip the data interval before projecting either end (also valid on log axes). */
export function drawYTarget(target: YTarget | undefined, domain: readonly [number, number], place: (v: number) => number, left: number, right: number, tickCount = 4, kind?: ScaleKind, frameFormat?: FormatValue): TargetDrawing {
  if (target === undefined) return { words: '' };
  const rule = target.value !== undefined;
  const [lo, hi] = rule ? [target.value, target.value] : target.range;
  const format = frameFormat ?? yNumberFormat(domain, place, tickCount, kind);
  const name = target.label + ': ' + (rule ? format(lo) : format(lo) + ' to ' + format(hi));
  const owner = target.layerId === undefined ? '' : ' on layer ' + target.layerId;
  const start = Math.max(domain[0], lo);
  const end = Math.min(domain[1], hi);
  const top = place(domain[1]);
  const bottom = place(domain[0]);
  const width = right - left;
  const height = bottom - top;
  if (!(width > 0 && height > 0)) return { words: ' — ' + name + owner + ' (no plot area)' };
  const outside = start > end;
  const touches = !rule && start === end;
  const status = outside ? ' (outside the y axis)' : touches ? ' (touches the edge of the y axis)' :
    lo < start || hi > end ? ' (partially visible)' : '';
  const text = name + owner + status;
  const labelOffset = outside ? 0 : Math.max(0, place(end) - top - 18);
  const ink = 'var(--vzf-ink-soft, currentColor)';
  return {
    words: ' — ' + text,
    mark: <>
      {!outside && !touches && <svg className="vzf-y-target" x={left} y={top} width={width} height={height} overflow="hidden" pointerEvents="none" aria-hidden="true">
        {rule ? <line x1={0} x2={width} y1={place(end) - top} y2={place(end) - top} stroke={ink} strokeDasharray="5 3" style={{ pointerEvents: 'none' }} />
          : <rect x={0} y={place(end) - top} width={width} height={place(start) - place(end)} fill={ink} fillOpacity={0.16} style={{ pointerEvents: 'none' }} />}
      </svg>}
      <foreignObject x={left} y={top} width={width} height={height} style={{ pointerEvents: 'none' }} aria-hidden="true">
        <div className="vzf-y-target-layout">
          <div style={{ flexBasis: labelOffset }} />
          <span className="vzf-y-target-label" style={{ pointerEvents: 'none' }}>{text}</span>
        </div>
      </foreignObject>
    </>,
  };
}

function logReferenceLabel(value: number): string {
  // An off-axis nonpositive value has no logarithmic tick.
  if (value <= 0) return String(value);
  const tick = logTickLabel(value);
  if (Number(tick) === value) return tick;
  return tick.includes('e') ? value.toExponential() : String(value);
}
