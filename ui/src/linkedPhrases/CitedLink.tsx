/**
 * `<CitedLink>` — a citation drawn: the element `citedLink` decides, around the
 * place's own words, with the sentence that goes with it.
 *
 * One component for every place, so a citation whose kind changes in place
 * (the strip at the next beat: a saved selection where a commit was) stays the
 * same `<button>` and keeps its focus: React keeps an element whose component
 * and tag did not change.
 *
 * The sentence (what the record says about the ref, or why it reaches nothing)
 * is its own element, `vzf-phrase-status`, inside the citation so its one
 * accessible name carries the words and the sentence; the stylesheet keeps it
 * out of a copy. `quiet` hides it from the eye and keeps it in the name, for a
 * sentence that would only repeat the words.
 */
import type { JSX, ReactNode } from 'react';
import { citedLink, citedLinkTag, type CitedLinkParts } from './citedLinkProps.js';

export interface CitedLinkComponentProps {
  readonly link: CitedLinkParts;
  /** The citation's words, as the place draws them. Rendered as given, never as HTML. */
  readonly children: ReactNode;
  /** Words drawn beside them, in parentheses: the check, or why a broken citation reaches nothing. */
  readonly sentence?: string;
  /** The sentence only repeats the words: kept in the name, hidden from the eye. */
  readonly quiet?: boolean;
}

export function CitedLink({ link, children, sentence, quiet = false }: CitedLinkComponentProps): JSX.Element {
  const props = citedLink(link);
  const said = sentence === undefined ? null : <span className={quiet ? 'vzf-phrase-status vzf-sr-only' : 'vzf-phrase-status'}> ({sentence})</span>;
  if (citedLinkTag(link.kind) === 'span') {
    return (
      <span {...(props as Record<string, unknown>)}>
        {children}
        {said}
      </span>
    );
  }
  return (
    <button {...props}>
      {children}
      {said}
    </button>
  );
}
