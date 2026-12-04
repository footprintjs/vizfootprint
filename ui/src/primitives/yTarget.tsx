import type { ReactElement } from 'react';
import type { YTarget } from 'vizfootprint/def';

interface TargetDrawing {
  readonly words: string;
  readonly mark?: ReactElement;
}

/** Use the mark's actual scale. Clip the data interval before projecting either end (also valid on log axes). */
export function drawYTarget(target: YTarget | undefined, domain: readonly [number, number], place: (v: number) => number, left: number, right: number): TargetDrawing {
  if (target === undefined) return { words: '' };
  const rule = target.value !== undefined;
  const [lo, hi] = rule ? [target.value, target.value] : target.range;
  const name = ` — ${target.label}: ${rule ? lo : `${lo} to ${hi}`}${target.layerId === undefined ? '' : ` on layer ${target.layerId}`}`;
  const start = Math.max(domain[0], lo);
  const end = Math.min(domain[1], hi);
  if (start > end) return { words: name + ' (outside the y axis)' };
  if (!rule && start === end) return { words: name + ' (touches the edge of the y axis)' };
  const top = place(domain[1]);
  const width = right - left;
  const height = place(domain[0]) - top;
  if (!(width > 0 && height > 0)) return { words: name + ' (no plot area)' };
  const y = place(end) - top;
  const ink = 'var(--vzf-ink-soft, currentColor)';
  const words = name + (lo < start || hi > end ? ' (partially visible)' : '');
  return {
    words,
    mark: <svg className="vzf-y-target" x={left} y={top} width={width} height={height} overflow="hidden" pointerEvents="none" aria-hidden="true">
      {rule ? <line x1={0} x2={width} y1={y} y2={y} stroke={ink} strokeDasharray="5 3" style={{ pointerEvents: 'none' }} />
        : <rect x={0} y={y} width={width} height={place(start) - place(end)} fill={ink} fillOpacity={0.16} style={{ pointerEvents: 'none' }} />}
    </svg>,
  };
}
