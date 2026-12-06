import { Fragment } from 'react';
import type { Note } from './reports.js';

/** The words on the badge, counted from the collection's entries. */
export function warningCount(count: number): string {
  return `${String(count)} ${count === 1 ? 'warning' : 'warnings'}`;
}

interface WarningItemsProps {
  readonly notes: readonly Note[];
  readonly id?: string;
  readonly className?: string;
  /** Out of the tab order while the list is out of sight. */
  readonly focusable?: boolean;
}

/** The one list of entries: each sentence after the layer IDs that reported it. */
export function WarningItems({ notes, id, className, focusable = true }: WarningItemsProps) {
  return (
    <ul className={className === undefined ? 'vzf-frame-warnings' : `vzf-frame-warnings ${className}`}
      aria-label="Chart warnings" tabIndex={focusable ? 0 : -1} id={id}>
      {notes.map(({ key, text, layers: ids }) => (
        <li key={key}>
          {ids.size > 0 && <><strong>{[...ids].map((id, index) => (
            <Fragment key={id}>{index > 0 && ', '}<span data-warning-layer={id}>{id}</span></Fragment>
          ))}</strong>{' — '}</>}
          {text}
        </li>
      ))}
    </ul>
  );
}
