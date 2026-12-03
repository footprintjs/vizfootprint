/**
 * "CHECK THIS NUMBER" — one checkbox per link of the draft whose words state
 * one number about a commit (`./linkMarks.ts` · `offerFor`). On, the saved
 * ref carries `claim: { measure: 'rows', value }` and every read says whether
 * the record holds it. A link whose words hold more than one number, or one
 * past what a count can be, says so in place of the checkbox. A link to a
 * bookmark or a saved selection, or words with no digit, offer nothing.
 */
import type { JSX } from 'react';
import type { TypedLink } from 'vizfootprint/prose';
import { offerFor } from './linkMarks.js';
import type { LinkMark } from './linkMarks.js';

const NO_NUMBER = {
  several: 'holds more than one number, so no single one can be checked',
  'too-large': 'holds a number larger than a count can be',
} as const;

export interface NumberChecksProps {
  /** The draft's links, in order (`parseLinks`). */
  readonly links: readonly TypedLink[];
  /** The editor's mark for each link, in the same order. */
  readonly marks: readonly LinkMark[];
  readonly onToggle: (index: number, checked: boolean) => void;
}

export function NumberChecks({ links, marks, onToggle }: NumberChecksProps): JSX.Element | null {
  const rows = links.flatMap((link, index) => {
    const offer = offerFor(link, marks[index]);
    if (offer.kind === 'toggle') {
      return [
        <li key={index}>
          <label>
            <input type="checkbox" checked={offer.checked} onChange={(e) => onToggle(index, e.currentTarget.checked)} /> check this number: {offer.value} in “{link.words}”
          </label>
        </li>,
      ];
    }
    return offer.reason !== undefined ? [<li key={index} className="vzf-soft">“{link.words}” {NO_NUMBER[offer.reason]}</li>] : [];
  });
  if (rows.length === 0) return null;
  return (
    <fieldset className="vzf-note-checks">
      <legend>Ask the record to check a number</legend>
      <ul>{rows}</ul>
    </fieldset>
  );
}
