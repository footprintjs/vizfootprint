/**
 * "CHECK THIS NUMBER" — one checkbox per link of the draft whose words state
 * one number about a commit (`./linkMarks.ts` · `offerFor`). On, the saved
 * ref carries `claim: { measure: 'rows', value }` and every read says whether
 * the record holds it. A link whose words hold more than one number, or one
 * past what a count can be, says so in place of the checkbox. A link to a
 * bookmark or a saved selection, or words with no digit, offer nothing. On a
 * dashboard with several tables a check must name one, which a note cannot do
 * yet: one line says so in place of every box.
 *
 * A check the note already carried that a save cannot keep is named here,
 * one line per link, before any save (`./storedCheck.ts`), and so is a link
 * the note opened without because no typed name reaches its target
 * (`./linkMarks.ts` · `openDraft`): saving keeps its words without it.
 */
import type { JSX } from 'react';
import type { TypedLink } from 'vizfootprint/prose';
import { offerFor } from './linkMarks.js';
import type { DroppedLink, LinkMark } from './linkMarks.js';
import { storedCheckFault } from './storedCheck.js';
import type { StoredCheckFault } from './storedCheck.js';

const NO_NUMBER = {
  several: 'holds more than one number, so no single one can be checked',
  'too-large': 'holds a number larger than a count can be',
} as const;

/** The one line on a dashboard with several tables. */
export const SEVERAL_TABLES = 'this dashboard has several tables; a check must name one, which a note cannot do yet';

/** Why a stored check is not kept, after the link's words. */
function notKept(fault: StoredCheckFault): string {
  switch (fault.kind) {
    case 'target':
      return `the check of ${fault.value} it carried cannot be kept: a number is checked only on a link to a commit, and this one links a ${fault.target}; saving keeps the link without it`;
    case 'no-table':
      return `the check of ${fault.value} it carried cannot be kept: this dashboard has several tables, and the check names none; saving keeps the link without it`;
    case 'table-gone':
      return `the check of ${fault.value} it carried names table “${fault.table}”, which this dashboard does not hold now; saving keeps the link without it`;
    case 'mismatch':
      return `the stored check (${fault.value}) does not match the words, so saving drops it`;
    case 'unreadable':
      return 'the check it carried cannot be read by this build; saving keeps the link without it';
  }
}

/** A link's target as the line names it: its kind and its id. */
const targetOf = ({ ref }: DroppedLink): string => (ref.commit !== undefined ? `commit “${ref.commit}”` : ref.bookmark !== undefined ? `bookmark “${ref.bookmark}”` : `saved selection “${ref.saved}”`);

export interface NumberChecksProps {
  /** The draft's links, in order (`parseLinks`). */
  readonly links: readonly TypedLink[];
  /** The editor's mark for each link, in the same order. */
  readonly marks: readonly LinkMark[];
  /** The stored links the draft opened without (`openDraft`), each named here before any save. */
  readonly dropped?: readonly DroppedLink[];
  /** The tables the dashboard holds at the cursor; absent = not known. */
  readonly tables?: readonly string[];
  readonly onToggle: (index: number, checked: boolean) => void;
}

export function NumberChecks({ links, marks, dropped = [], tables, onToggle }: NumberChecksProps): JSX.Element | null {
  let severalTables = false;
  const gone = dropped.map((link, index) => (
    <li key={`gone${index}`}>
      “{link.words}”: the link it carried to {targetOf(link)} cannot be kept: no name a link can type reaches it here; saving keeps the words without it
    </li>
  ));
  const rows = links.flatMap((link, index) => {
    const mark = marks[index];
    const from = mark?.from;
    const fault = from !== undefined ? storedCheckFault(from.ref, link.words, tables) : undefined;
    const said = fault !== undefined ? [<li key={`kept${index}`}>“{link.words}”: {notKept(fault)}</li>] : [];
    const offer = offerFor(link, mark, tables);
    if (offer.kind === 'toggle') {
      return [
        ...said,
        <li key={index}>
          <label>
            <input type="checkbox" checked={offer.checked} onChange={(e) => onToggle(index, e.currentTarget.checked)} /> check this number: {offer.value} in “{link.words}”{offer.table !== undefined ? ` on table “${offer.table}”` : ''}
          </label>
        </li>,
      ];
    }
    if (offer.reason === 'tables') {
      severalTables = true;
      return said;
    }
    return [...said, ...(offer.reason !== undefined ? [<li key={index} className="vzf-soft">“{link.words}” {NO_NUMBER[offer.reason]}</li>] : [])];
  });
  if (severalTables) rows.push(<li key="tables" className="vzf-soft">{SEVERAL_TABLES}</li>);
  rows.unshift(...gone);
  if (rows.length === 0) return null;
  return (
    <fieldset className="vzf-note-checks">
      <legend>Ask the record to check a number</legend>
      <ul>{rows}</ul>
    </fieldset>
  );
}
