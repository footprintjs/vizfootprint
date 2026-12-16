import { useState, type RefObject } from 'react';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

/**
 * The bar's laid-out width (`clientWidth`), kept current as it resizes. The
 * bar's width comes from its container, never from what it draws, so reading
 * it to decide what to draw cannot loop. Null where nothing measures layout
 * (no `ResizeObserver`), and the bar then shows everything.
 */
export function useBarWidth(bar: RefObject<HTMLElement | null>): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useIsomorphicLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const el = bar.current;
    /* v8 ignore next -- the ref rides the bar this same render returns; React attaches it before layout effects run */
    if (el === null) return;
    const measure = (): void => setWidth(el.clientWidth || null);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [bar]);
  return width;
}
