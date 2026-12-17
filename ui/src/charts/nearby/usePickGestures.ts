import { useRef, type PointerEvent } from 'react';
import type { Point } from 'vizfootprint/interaction';
import type { BrushHandlers } from '../../primitives/brush.js';
import { withinTap } from '../../primitives/brushAxis.js';
import { svgPoint, validPoint } from '../../primitives/svgPoint.js';
import { heldByAnother, startsDrag, takeDrag } from '../../primitives/takeDrag.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';
import { contains, region, trace, type createPreview } from './region.js';
import type { NearbyInput, NearbyPlot, PickMode, PickRegion } from './types.js';

type Press = PointerEvent<SVGSVGElement>;
type Anchor = { pointerId: number; path: readonly Point[]; state: 'held' | 'moved' | 'released'; area: boolean };

// Coordinate one press with window gestures. A changed picture cancels its anchor.
export function usePickGestures(
  options: NearbyInput | undefined, plot: NearbyPlot | undefined, mode: PickMode,
  draft: ReturnType<typeof createPreview>,
  request: (target: string | Point | PickRegion) => 'delivered' | 'unavailable' | 'miss',
  dropBrush?: () => void,
) {
  const anchor = useRef<Anchor | null>(null);
  useIsomorphicLayoutEffect(() => {
    anchor.current = null;
  }, [draft]);
  function begin(ev: Press) {
    const held = heldByAnother(ev.currentTarget, anchor.current?.pointerId, ev);
    // A second finger retires the region, even on a chart without zoom.
    // Without pointer capture, track the held region until release or cancel.
    if (
      mode !== 'nearest' &&
      ev.pointerType === 'touch' &&
      (held ||
        ev.isPrimary === false ||
        (!ev.currentTarget.hasPointerCapture && anchor.current?.area && anchor.current.pointerId !== ev.pointerId))
    ) {
      anchor.current = null;
      draft.show();
      dropBrush?.();
      return;
    }
    if (ev.button || held) return;
    const start = svgPoint(ev);
    if (!validPoint(start)) return;
    const area =
      mode !== 'nearest' &&
      !!plot &&
      contains(start, plot) &&
      !ev.shiftKey &&
      startsDrag(ev) &&
      !(ev.target as Element).closest('.vzf-axis-group,[role="button"]');
    anchor.current = { pointerId: ev.pointerId, path: [start], state: 'held', area };
    if (area) {
      dropBrush?.();
      takeDrag(ev);
      ev.currentTarget.setPointerCapture?.(ev.pointerId);
      draft.show([start]);
    }
  }
  // Both touches must reach the zoom handler. Only the ordinary brush below
  // it should miss the press that started a region or turned into a pinch.
  function over(brush: BrushHandlers): BrushHandlers {
    if (mode === 'nearest') return brush;
    return {
      ...brush,
      'data-vzf-drag': 'xy',
      onPointerDown(ev) {
        if (anchor.current?.pointerId === ev.pointerId && !anchor.current.area) brush.onPointerDown(ev);
      },
    };
  }
  function move(ev: Press) {
    const down = anchor.current;
    if (!down || down.pointerId !== ev.pointerId || down.state !== 'held') return;
    const point = svgPoint(ev);
    if (!validPoint(point)) return cancel(ev);
    if (down.area) {
      down.path = trace(mode, down.path, point);
      if (ev.type !== 'pointerup') return draft.show(down.path);
      anchor.current = null;
      const shape = region(mode, down.path, options?.maxDistance);
      if (shape) request(shape);
      else draft.show([], 'Draw a region. No change.');
    } else {
      const start = down.path[0]!;
      if (!withinTap(start.x, point.x) || !withinTap(start.y, point.y)) down.state = 'moved';
      else if (ev.type === 'pointerup') down.state = 'released';
    }
  }
  function cancel(ev: Press) {
    // A dot can lose implicit touch capture to its own chart. Only the
    // chart losing capture ends a region.
    if (ev.type === 'lostpointercapture' && (ev.target !== ev.currentTarget || !anchor.current?.area)) return;
    if (anchor.current?.pointerId === ev.pointerId) {
      anchor.current = null;
      draft.show();
    }
  }
  function tap(target: EventTarget, dotsOnly: boolean): boolean {
    if (!options) return false;
    const id = (target as Element).closest('[data-vzf-nearby]')?.getAttribute('data-vzf-nearby');
    const down = anchor.current;
    anchor.current = null;
    if (dotsOnly && id == null) return false;
    // A flat box drag or a flick across the brush axis belongs to the brush.
    // Only a genuine miss should clear. A hit with unavailable keys must not.
    if (down?.state !== 'released') return false;
    if (id == null) return request(down.path[0]!) !== 'miss';
    request(id);
    return true;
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
