import { useEffect, useRef, useState } from 'react';

const GRIP = 16;
export const MIN_SPLIT_WIDTH = 760;

/** Measure the space left by any sidebar, independently of the page width. */
export function useRoom() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const area = ref.current!;
    function measure() {
      const next = area.clientWidth;
      const owner = area.closest('[data-vzf="workspace"]')!;
      const focused = area.ownerDocument.activeElement;
      if (next < MIN_SPLIT_WIDTH && focused?.matches('[data-vzf="split-control"]') && owner.contains(focused)) {
        owner.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')!.focus();
      }
      setWidth(next);
    }
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(area);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** Leave each pane at least 300 px. Persist the user's ratio across a temporary shrink. */
export function paneGeometry(width: number, percent: number) {
  const usable = width - GRIP;
  const min = Math.ceil(30000 / usable);
  const max = 100 - min;
  const clamp = (value: number) => Math.max(min, Math.min(max, Math.round(value)));
  const current = Number.isFinite(percent) ? clamp(percent) : 50;
  return {
    usable, min, max, current, clamp,
    columns: `${current}fr ${GRIP}px ${100 - current}fr`,
  };
}

interface SeparatorProps {
  geometry: ReturnType<typeof paneGeometry>;
  controls: string;
  resize: (percent: number) => void;
}

export function Separator({ geometry, controls, resize }: SeparatorProps) {
  const { min, max, current, clamp, usable } = geometry;
  const commands = new Map([
    ['ArrowLeft', current - 5], ['ArrowRight', current + 5], ['Home', min], ['End', max],
  ]);
  return (
    <div role="separator" tabIndex={0} data-vzf="split-control" className="vzfw-grip"
      aria-label="Resize sheets" aria-controls={controls} aria-orientation="vertical"
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={current}
      onKeyDown={event => {
        const next = commands.get(event.key);
        if (next === undefined) return;
        event.preventDefault();
        resize(clamp(next));
      }}
      onPointerDown={event => {
        // with Ctrl the press opens the menu on a Mac
        if (event.button !== 0 || event.ctrlKey) return;
        // With the page's text selected the browser would start a drag of its own, which cancels this one.
        // Refusing that also refuses the press its focus, so the separator takes it here.
        event.preventDefault();
        event.currentTarget.focus({ preventScroll: true });
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const grip = event.currentTarget;
        if (!grip.hasPointerCapture(event.pointerId)) return;
        const left = grip.parentElement!.getBoundingClientRect().left;
        resize(clamp((event.clientX - left - GRIP / 2) * 100 / usable));
      }}
    />
  );
}
