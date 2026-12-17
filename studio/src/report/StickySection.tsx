import { useEffect, useRef, useState, type JSX, type CSSProperties, type ReactNode } from 'react';

/** A chart can stick only inside its own section and must leave room for reading. */
export function StickySection({ id, title, body, figures, grid, inset = 0 }: {
  id?: string; title: ReactNode; body: ReactNode; figures: ReactNode; grid: CSSProperties; inset?: number;
}): JSX.Element {
  const article = useRef<HTMLElement>(null);
  const group = useRef<HTMLDivElement>(null);
  const top = Number.isFinite(inset) && inset >= 0 ? inset : 0;
  const [size, setSize] = useState({ narrow: true, pin: false });
  useEffect(() => {
    // With no size observer the notes and figures remain in ordinary reading order.
    if (typeof ResizeObserver === 'undefined') return;
    const section = article.current!;
    const figures = group.current!;
    const win = section.ownerDocument.defaultView!;
    let scroller = section.parentElement;
    while (scroller && !/^(auto|scroll|hidden|overlay)$/.test(win.getComputedStyle(scroller).overflowY)) {
      scroller = scroller.parentElement;
    }
    const measure = () => {
      const available = scroller ? Math.min(scroller.clientHeight, win.innerHeight) : win.innerHeight;
      const narrow = section.clientWidth < 624;
      const height = figures.offsetHeight;
      const pin = height > 0 && top + height <= available * (narrow ? 0.45 : 0.85);
      setSize(was => was.narrow === narrow && was.pin === pin ? was : { narrow, pin });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    observer.observe(figures);
    if (scroller) observer.observe(scroller);
    win.addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      win.removeEventListener('resize', measure);
    };
  }, [top]);

  const stacked = size.narrow && size.pin;
  return (
    <article ref={article} id={id} data-vzf="inline-finding" data-layout="sticky"
      style={size.narrow ? { display: 'flex', flexDirection: 'column' } : {
        display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', alignItems: 'start', gap: '1.5rem',
      }}>
      <header style={{ display: stacked ? 'contents' : 'block', overflowWrap: 'anywhere' }}>
        {title}
        <div style={{ order: 2, overflowWrap: 'anywhere' }} onFocus={event => {
          // A keyboard focus can land behind a pinned figure on a small screen.
          if (stacked && event.target.getBoundingClientRect().top < group.current!.getBoundingClientRect().bottom) {
            event.target.scrollIntoView({ block: 'center' });
          }
        }}>{body}</div>
      </header>
      <div data-vzf="inline-figures" ref={group} style={{
        ...grid, minWidth: 0, order: 1, alignSelf: 'start', width: '100%',
        ...(size.pin && { position: 'sticky', top }),
        ...(stacked && { zIndex: 1, background: 'var(--vzf-report-paper, Canvas)' }),
      }}>{figures}</div>
    </article>
  );
}
