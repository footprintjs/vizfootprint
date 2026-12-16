import { useRef, type PointerEvent } from 'react';
import { startsDrag } from '../../primitives/takeDrag.js';
import { maxLasso } from '../spatial/coordinates.js';
import type { SpatialPoint as Point } from '../spatial/index.js';
import { drawnText, plot } from './entry.js';
import type { SpatialBrushProps, Tool } from './types.js';

export interface Draft {
  readonly text: string;
  readonly pixels?: readonly Point[];
  readonly issue?: string;
}

type Press = PointerEvent<SVGRectElement>;
interface SketchProps {
  readonly map: SpatialBrushProps;
  readonly tool: Exclude<Tool, 'viewport'>;
  readonly draft: Draft;
  readonly onChange: (draft: Draft) => void;
}

function locate(event: Press, map: SpatialBrushProps): Point | undefined {
  const box = event.currentTarget.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const rect = plot(map);
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  return [rect.x + clamp((event.clientX - box.left) / box.width) * rect.width,
    rect.y + clamp((event.clientY - box.top) / box.height) * rect.height];
}

function Trace({ tool, points }: { tool: Tool; points: readonly Point[] }) {
  const [x, y] = points[0]!, [x1, y1] = points[points.length - 1]!;
  if (tool === 'box') return <rect x={Math.min(x, x1)} y={Math.min(y, y1)} width={Math.abs(x - x1)} height={Math.abs(y - y1)}/>;
  // A geographic circle need not project to a screen circle. Only show the measured spoke.
  if (tool === 'radius') return <><circle cx={x} cy={y} r={3}/><line x1={x} y1={y} x2={x1} y2={y1}/></>;
  return <polygon points={points.map(p => p.join(',')).join(' ')}/>;
}

export function Sketch({ map, tool, draft, onChange }: SketchProps) {
  const drag = useRef<{ id: number; points: readonly Point[] } | null>(null);
  function begin(event: Press) {
    if (!startsDrag(event) || drag.current) return;
    const point = locate(event, map);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.closest<HTMLElement>('[role="group"]')!.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { id: event.pointerId, points: [point] };
    onChange({ text: '', pixels: [point] });
  }
  function cancel(event: Press) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    onChange({ text: '' });
  }
  function advance(event: Press, release: boolean) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    const next = locate(event, map);
    if (!next) return cancel(event);
    const points = active.points;
    const last = points[points.length - 1]!;
    const distance = Math.hypot(last[0] - next[0], last[1] - next[1]);
    if (tool === 'lasso') {
      if (!release && distance < 3) return;
      if (distance > 0) active.points = [...points, next];
      if (active.points.length > maxLasso) {
        drag.current = null;
        return onChange({ text: '', issue: 'Lasso too long. Draw fewer bends or enter coordinates.' });
      }
    } else active.points = [points[0]!, next];
    if (!release) return onChange({ text: '', pixels: active.points });
    drag.current = null;
    const text = drawnText(map, tool, active.points);
    onChange(text ? { text, pixels: active.points } : { text, issue: 'Cannot read these coordinates.' });
  }
  return <svg aria-hidden="true" width={map.width} height={map.height} viewBox={`0 0 ${map.width} ${map.height}`}>
    <rect {...plot(map)} fill="transparent" style={{ cursor: 'crosshair', touchAction: 'none', pointerEvents: 'all' }}
      onPointerDown={begin} onPointerMove={e => advance(e, false)} onPointerUp={e => advance(e, true)}
      onPointerCancel={cancel} onLostPointerCapture={cancel}/>
    {draft.pixels && <g stroke="var(--vzf-brand, currentColor)" strokeWidth={2} fill="var(--vzf-brand, currentColor)" fillOpacity={0.15}>
      <Trace tool={tool} points={draft.pixels}/>
    </g>}
  </svg>;
}
