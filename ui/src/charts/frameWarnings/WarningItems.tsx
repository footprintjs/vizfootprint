import { Fragment } from 'react';
import type { Note } from './reports.js';

/** The one list of entries: each sentence after the layer IDs that reported it. */
export function WarningItems({ notes }: { readonly notes: readonly Note[] }) {
  return (
    <ul className="vzf-frame-warnings" aria-label="Chart warnings" tabIndex={0}>
      {notes.map(({ key, text, layers: ids }) => (
        <li key={key}>
          <strong>{[...ids].map((id, index) => (
            <Fragment key={id}>{index > 0 && ', '}<span data-warning-layer={id}>{id}</span></Fragment>
          ))}</strong>
          {' — '}{text}
        </li>
      ))}
    </ul>
  );
}
