import { useEffect, useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { WarningItems, warningCount } from './WarningItems.js';
import type { Note } from './reports.js';
import type { PlotBox } from './WarningNotes.js';

/**
 * The disclosure pattern (WAI-ARIA Authoring Practices): one button that shows and hides the list.
 * It covers the plot rectangle only, so the button stands in the plot's top-right corner and never
 * over an axis label, and the open list is no taller than the plot. Closed, the list is hidden from
 * sight only, so a screen reader still reaches every entry.
 *
 * The button carries `data-vzf-disclosure`: pressing it only shows or hides words the page already
 * holds, so it records nothing, like a hover. A host that pauses every act on a figure (a story's
 * read-only stage) lets a press on a marked control through.
 */
export function WarningBadge({ notes, plot }: { readonly notes: readonly Note[]; readonly plot: PlotBox }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  // a press anywhere else closes it: focus does not move on a press in every browser, so blur alone cannot
  useEffect(() => {
    if (!open) return;
    const pressed = (event: Event) => { if (!layer.current!.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', pressed);
    return () => document.removeEventListener('pointerdown', pressed);
  }, [open]);
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    setOpen(false);
    button.current!.focus();
  };
  const closeOnLeave = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  };
  return (
    <div ref={layer} className="vzf-warning-badge" onKeyDown={closeOnEscape} onBlur={closeOnLeave}
      style={{ left: plot.left, top: plot.top, width: plot.right - plot.left, height: plot.bottom - plot.top }}>
      <button ref={button} type="button" className="vzf-warning-toggle" data-vzf-disclosure=""
        aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        {warningCount(notes.length)}
      </button>
      <WarningItems notes={notes} id={listId} focusable={open}
        className={open ? 'vzf-warning-overlay' : 'vzf-warning-overlay vzf-warning-closed'} />
    </div>
  );
}
