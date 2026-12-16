import { useState, type RefObject } from 'react';
import type { FlowRoom } from './flowRows.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

/**
 * The flow band's measured room (`FlowRoom`): its width, the gap between its cells, and a cell's chrome
 * around its chart frame, read from the laid-out band and kept current as the band resizes. Asked only
 * while `active` (the flow preset, with a chart that declares its least width), so a band that does not
 * wrap observes nothing. Undefined until measured, and where there is no layout to measure.
 */
export function useFlowRoom(band: RefObject<HTMLElement | null>, active: boolean): FlowRoom | undefined {
  const [room, setRoom] = useState<FlowRoom | undefined>(undefined);
  useIsomorphicLayoutEffect(() => {
    if (!active || typeof ResizeObserver === 'undefined') return;
    const el = band.current;
    /* v8 ignore next -- the ref rides the band this same render returns; React attaches it before layout effects run */
    if (el === null) return;
    const measure = (): void => {
      // active means a chart declares its width, so the band has a cell, and every cell its chart frame
      const cell = el.querySelector<HTMLElement>(':scope > .vzf-cockpit-cell')!;
      const frame = cell.querySelector<HTMLElement>('[data-vzf="chart-frame"]')!;
      const width = el.clientWidth;
      const gap = Number.parseFloat(getComputedStyle(el).columnGap) || 0;
      const chrome = cell.offsetWidth - frame.offsetWidth;
      setRoom((prev) => (prev !== undefined && prev.width === width && prev.gap === gap && prev.chrome === chrome ? prev : { width, gap, chrome }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [band, active]);
  return active ? room : undefined;
}
