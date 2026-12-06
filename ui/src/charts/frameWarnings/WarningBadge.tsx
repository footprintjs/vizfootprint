import { useId, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { WarningItems, warningCount } from './WarningItems.js';
import type { Note } from './reports.js';

/**
 * The disclosure pattern (WAI-ARIA Authoring Practices): one button that shows and hides the list.
 * Closed, the list is hidden from sight only, so a screen reader still reaches every entry.
 */
export function WarningBadge({ notes }: { readonly notes: readonly Note[] }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const button = useRef<HTMLButtonElement>(null);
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
    <div className="vzf-warning-badge" onKeyDown={closeOnEscape} onBlur={closeOnLeave}>
      <button ref={button} type="button" className="vzf-warning-toggle"
        aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
        {warningCount(notes.length)}
      </button>
      <WarningItems notes={notes} id={listId} focusable={open}
        className={open ? 'vzf-warning-overlay' : 'vzf-warning-overlay vzf-sr-only'} />
    </div>
  );
}
