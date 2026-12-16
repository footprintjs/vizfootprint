import { useRef, type PointerEvent, type MouseEvent } from 'react';
import { plotOf, type XY } from '../../charts/mapSpace.js';
import type { MapCamera } from '../frame/camera.js';
import { startGesture } from './gesture.js';
import { startsDrag, takeDrag } from '../../primitives/takeDrag.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';

type Input = PointerEvent<HTMLDivElement>;

/** Preview the committed SVG without publishing a new context on every pixel. */
export function useGestures(
  camera: MapCamera,
  width: number,
  height: number,
  revision: string,
  commit: (value: MapCamera) => void,
) {
  const active = useRef<ReturnType<typeof startGesture>>();
  const layer = useRef<SVGGElement | null>(null);
  const suppress = useRef(false);
  const plot = plotOf(width, height);
  const cancel = () => {
    layer.current?.removeAttribute('transform');
    active.current = undefined;
  };
  useIsomorphicLayoutEffect(() => {
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('blur', cancel);
      cancel();
    };
  }, [revision]);
  function position(e: Input) {
    const rect = e.currentTarget.getBoundingClientRect();
    const k = rect.width / width;
    const point: XY = [e.clientX - rect.left - k * plot.x, e.clientY - rect.top - k * plot.y];
    return { point, k };
  }
  return {
    onPointerDown(e: Input) {
      // the click of the last move has come or never will: this press's own is the map's again, with Ctrl too
      if (!active.current) suppress.current = false;
      if (!startsDrag(e)) return;
      const { point, k } = position(e);
      if (!k || point[0] < 0 || point[0] > k * plot.w || point[1] < 0 || point[1] > k * plot.h) return;
      takeDrag(e);
      if (!active.current) {
        layer.current = e.currentTarget.querySelector('[data-vzf-geography]');
        active.current = startGesture(plot.w * k, plot.h * k, camera);
      }
      active.current.start(e.pointerId, point);
    },
    onPointerMove(e: Input) {
      const preview = active.current?.move(e.pointerId, position(e).point);
      if (!preview) return;
      suppress.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      const k = preview.zoom / camera.zoom;
      const dx = (1 - k) * (plot.x + plot.w / 2) + (camera.x - preview.x) * preview.zoom * plot.w;
      const dy = (1 - k) * (plot.y + plot.h / 2) + (camera.y - preview.y) * preview.zoom * plot.h;
      layer.current!.setAttribute('transform', 'translate(' + dx + ' ' + dy + ') scale(' + k + ')');
    },
    onClickCapture(e: MouseEvent) {
      if (suppress.current && e.detail) e.stopPropagation();
    },
    onPointerUp(e: Input) {
      const end = active.current?.finish(e.pointerId);
      if (!end) return;
      cancel();
      if (end.moving) commit(end.camera);
    },
    onPointerCancel: cancel,
  };
}
