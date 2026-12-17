import { useMemo, useRef, type PointerEvent } from 'react';
import type { Point } from 'vizfootprint/interaction';
import { brushPosition } from '../../primitives/brushAxis.js';
import { heldByAnother } from '../../primitives/takeDrag.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { picker } from './pick.js';
import type { NearbyMark, NearbyOptions, NearbyPlot } from './types.js';

type Press = PointerEvent<SVGSVGElement>;
type Anchor = { pointerId: number; start: Point; state: 'held' | 'moved' | 'released' };

function project(ev: Press, plot?: NearbyPlot): Point {
  const matrix = ev.currentTarget.getScreenCTM?.()?.inverse();
  if (matrix) return {
    x: matrix.a * ev.clientX + matrix.c * ev.clientY + matrix.e,
    y: matrix.b * ev.clientX + matrix.d * ev.clientY + matrix.f,
  };
  return plot
    ? { x: brushPosition('x', ev, plot.width), y: brushPosition('y', ev, plot.height) }
    : { x: ev.clientX, y: ev.clientY };
}

/** Capture never selects. The chart's existing brush decides if a release is a tap. */
export function useNearbyMarks(
  options: NearbyOptions | undefined,
  read: () => readonly NearbyMark[],
  plot?: NearbyPlot,
  dropBrush?: () => void,
) {
  // A release belongs to the mode that took the press. Brush callbacks change
  // on ordinary renders, so only a change in tap ownership retires the drag.
  const enabled = options !== undefined;
  useIsomorphicLayoutEffect(() => { dropBrush?.(); }, [enabled]);
  const pick = useMemo(() => options && picker(read, plot, options),
    [read, options?.createIndex, options?.strategy, plot?.left, plot?.right, plot?.top, plot?.bottom, plot?.width, plot?.height]);
  const anchor = useRef<Anchor | null>(null);
  useIsomorphicLayoutEffect(() => { anchor.current = null; }, [pick, options?.k, options?.maxDistance]);
  useIsomorphicLayoutEffect(() => {
    if (!options?.bind || !pick) return;
    const { bind } = options;
    let active = true;
    bind(id => active && pick(id, options));
    return () => { active = false; bind(null); };
  }, [pick, options?.bind, options?.k, options?.maxDistance, options?.onPick]);

  function begin(ev: Press) {
    if (ev.button || heldByAnother(ev.currentTarget, anchor.current?.pointerId, ev)) return;
    anchor.current = { pointerId: ev.pointerId, start: project(ev, plot), state: 'held' };
  }
  // A vertical movement is still a drag on an x-only brush. Never pick a neighbor in its place.
  function move(ev: Press) {
    const down = anchor.current;
    if (down?.pointerId !== ev.pointerId || down.state !== 'held') return;
    const { x, y } = project(ev, plot);
    if (Math.max(Math.abs(x - down.start.x), Math.abs(y - down.start.y)) >= 4) down.state = 'moved';
    else if (ev.type === 'pointerup') down.state = 'released';
  }
  function cancel(ev: Press) {
    if (anchor.current?.pointerId === ev.pointerId) anchor.current = null;
  }
  function tap(target: EventTarget, dotsOnly: boolean): boolean {
    if (!options || !pick) return false;
    const id = (target as Element).closest('[data-vzf-nearby]')?.getAttribute('data-vzf-nearby');
    const down = anchor.current;
    anchor.current = null;
    if (dotsOnly && id == null) return false;
    if (down?.state !== 'released') return true;
    if (id == null) return pick(down.start, options);
    pick(id, options);
    return true;
  }
  return {
    capture: pick ? { onPointerDownCapture: begin, onPointerMoveCapture: move, onPointerUpCapture: move, onPointerCancelCapture: cancel } : {},
    onMarkTap: (target: EventTarget) => tap(target, false),
    onDotTap: (target: EventTarget) => tap(target, true),
  };
}
