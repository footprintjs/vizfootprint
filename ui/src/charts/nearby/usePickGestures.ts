import { useMemo, type PointerEvent } from 'react';
import type { Point } from 'vizfootprint/interaction';
import { pressTracker, type createPickPreview } from 'vizfootprint/selection';
import type { BrushHandlers } from '../../primitives/brush.js';
import { svgPoint } from '../../primitives/svgPoint.js';
import { heldByAnother, startsDrag, takeDrag } from '../../primitives/takeDrag.js';
import type { NearbyInput, NearbyPlot, PickMode, PickRegion } from './types.js';

type Press = PointerEvent<SVGSVGElement>;

// Project pointer events into one tracker per committed picture.
export function usePickGestures(
  options: NearbyInput | undefined, plot: NearbyPlot | undefined, mode: PickMode,
  draft: ReturnType<typeof createPickPreview>,
  request: (target: string | Point | PickRegion) => 'delivered' | 'unavailable' | 'miss',
  dropBrush?: () => void,
) {
  // Renderers can recreate the plot object on each render. Retire a press
  // on actual geometry, mode or radius changes, not a new object identity.
  const radius = options?.maxDistance;
  const press = useMemo(
    () => pressTracker({ mode, plot, radius, preview: draft }),
    [draft, mode, radius, plot?.left, plot?.top, plot?.right, plot?.bottom],
  );

  function begin(ev: Press) {
    const chart = ev.currentTarget;
    const action = press.down(ev.pointerId, svgPoint(ev), {
      held: typeof chart.hasPointerCapture === 'function' ? heldByAnother(chart, press.pointerId, ev) : undefined,
      touch: ev.pointerType === 'touch',
      primary: ev.isPrimary,
      button: ev.button,
      draws: mode !== 'nearest' && !ev.shiftKey && startsDrag(ev)
        && !(ev.target as Element).closest('.vzf-axis-group,[role="button"]'),
    });
    if (action === 'draw' || action === 'pinch') dropBrush?.();
    if (action === 'draw') {
      takeDrag(ev);
      chart.setPointerCapture?.(ev.pointerId);
    }
  }

  // Both touches must reach zoom. Only the ordinary brush misses a pinch or region.
  function over(brush: BrushHandlers): BrushHandlers {
    if (mode === 'nearest') return brush;
    return {
      ...brush,
      'data-vzf-drag': 'xy',
      onPointerDown(ev) {
        if (press.drawsBrush(ev.pointerId)) brush.onPointerDown(ev);
      },
    };
  }

  function move(ev: Press) {
    if (!press.tracking(ev.pointerId)) return;
    const point = svgPoint(ev);
    if (ev.type !== 'pointerup') return press.move(ev.pointerId, point);
    const shape = press.up(ev.pointerId, point);
    if (shape) request(shape);
  }

  function cancel(ev: Press) {
    // Ignore a dot handing implicit touch capture to its own chart.
    const lost = ev.type === 'lostpointercapture';
    if (!lost || ev.target === ev.currentTarget) press.cancel(ev.pointerId, lost);
  }

  function tap(target: EventTarget, dotsOnly: boolean): boolean {
    if (!options) return false;
    const id = (target as Element).closest('[data-vzf-nearby]')?.getAttribute('data-vzf-nearby');
    const hit = press.takeTap(id, dotsOnly);
    return hit !== undefined && request(hit) !== 'miss';
  }

  return {
    over,
    capture: options
      ? {
          onPointerDownCapture: begin,
          onPointerMoveCapture: move,
          onPointerUpCapture: move,
          onPointerCancelCapture: cancel,
          onLostPointerCapture: cancel,
        }
      : {},
    onMarkTap: (target: EventTarget) => tap(target, false),
    onDotTap: (target: EventTarget) => tap(target, true),
  };
}
