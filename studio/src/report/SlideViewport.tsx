import { useIsomorphicLayoutEffect } from '../useIsomorphicLayoutEffect.js';
import { useRef, type ReactNode } from 'react';

/** Experimental. Give this frame a bounded parent and one complete read-only
 * finding. Controls belong outside. Omit the wrapper for natural reading size. */
export function SlideViewport({ children }: { readonly children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useIsomorphicLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const box = frame.current!, page = sheet.current!;
    // Measure the natural layout, never a previously scaled rectangle.
    const fit = () => {
      const width = box.clientWidth, height = box.clientHeight;
      const scale = Math.min(1, width / (page.scrollWidth || 1), height / (page.offsetHeight || 1));
      page.style.transformOrigin = page.scrollWidth > width ? 'top left' : 'top center';
      if (scale > 0) page.style.transform = 'scale(' + scale + ')';
    };
    const observer = new ResizeObserver(fit);
    box.setAttribute('data-vzf-slide-fit', '');
    box.style.overflow = 'clip';
    observer.observe(box);
    observer.observe(page);
    fit();
    return () => {
      observer.disconnect();
      box.removeAttribute('data-vzf-slide-fit');
      box.style.removeProperty('overflow');
      page.style.removeProperty('transform');
    };
  }, []);
  return <div ref={frame} style={{ minWidth: 0, minHeight: 0, height: '100%', flex: '1 1 0' }}>
    <div ref={sheet} style={{ display: 'flow-root' }}>{children}</div>
  </div>;
}
