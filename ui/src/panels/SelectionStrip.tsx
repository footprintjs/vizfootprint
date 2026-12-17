import { useEffect, useId, useRef, useState, type JSX, type ReactNode } from 'react';

/** The same controls live in the single-line track and its expanded view.
 * In particular, the agent and the keyboard always find one clear button per filter. */
export function SelectionStrip({ count, children, actions }: {
  readonly count: number;
  readonly children: ReactNode;
  readonly actions: ReactNode;
}): JSX.Element {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const active = count > 0;

  useEffect(() => {
    if (!open) return;
    if (!active) {
      setOpen(false);
      return;
    }
    const strip = root.current!;
    const closeOutside = (event: Event): void => {
      if (!event.composedPath().includes(strip)) setOpen(false);
    };
    const doc = strip.ownerDocument;
    doc.addEventListener('pointerdown', closeOutside, true);
    doc.addEventListener('focusin', closeOutside, true);
    return () => {
      doc.removeEventListener('pointerdown', closeOutside, true);
      doc.removeEventListener('focusin', closeOutside, true);
    };
  }, [open, active]);

  return (
    <div ref={root} className="vzf-selection-strip" data-expanded={active && open}
      onClickCapture={(event) => {
        // A focused clear button may disappear on the next render. Keep Escape
        // and Tab on this strip, even when the final selection goes away.
        const target = event.target as Element;
        if (target.closest('[data-vzf="selection-clear"], [data-vzf="selection-clear-all"]')) {
          toggle.current!.focus({ preventScroll: true });
        }
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.stopPropagation();
          setOpen(false);
          toggle.current!.focus();
        }
      }}
    >
      <button
        ref={toggle} type="button" className="vzf-control vzf-control-quiet vzf-strip-toggle"
        aria-disabled={!active} tabIndex={active ? 0 : -1}
        aria-expanded={active && open} aria-controls={active ? id : undefined}
        aria-label={active ? `In force, ${count} ${count === 1 ? 'selection' : 'selections'}` : undefined}
        onClick={() => setOpen(active && !open)}
      >
        {active ? <>
          <span className="vzf-strip-label">In force</span> {count}
          <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </> : 'No active selections'}
      </button>
      {active && (
        <>
          <div id={id} className="vzf-strip-track" role="region" aria-label="Selection details" tabIndex={0}>
            {children}
          </div>
          <div className="vzf-strip-actions">{actions}</div>
        </>
      )}
    </div>
  );
}
