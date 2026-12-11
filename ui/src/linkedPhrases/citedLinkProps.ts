/**
 * A CITED PHRASE'S ELEMENT — the one owner of what a citation in words is on
 * the page, wherever it is drawn: a note, a reply added as a note, a story's
 * beat words and its citation strip. Each place hands its look (its classes)
 * and its words; this decides the element, its attributes and its press, so the
 * places cannot drift.
 *
 * What a citation does is one word, `data-vzf-link`, that a stylesheet, a test
 * and a host read:
 *  - `seek`: it cites a commit or a bookmark — a moment. A `<button>` whose
 *    press moves the dashboard there; it carries `data-vzf-seek` (it only
 *    navigates, so a surface that pauses acting leaves it working). Pointing
 *    lights the rows the selection in force at that moment picks, when the
 *    words are linked; a moment with none lights nothing and says so.
 *  - `apply`: it cites a saved selection where a press may act (a note). A
 *    `<button>` whose press applies the selection; pointing lights its rows
 *    when the words are linked.
 *  - `pin`: it cites a saved selection where a press may not act (a story, read
 *    only). A toggle `<button>` (WAI-ARIA button pattern, `aria-pressed`) whose
 *    press keeps its rows lit; while its rows are read again it is the same
 *    button, `aria-disabled`, saying so.
 *  - `broken`: the ref no longer reaches what it cites (the target is not held,
 *    or not on the words' path, or the story could not place it). Never a
 *    control: a `<span>` of the author's words with the sentence that says why,
 *    drawn beside them, so it is neither a silent dead button nor a link that
 *    moves somewhere else.
 *  - `words`: the page links nothing here (a saved selection on a page that
 *    reads no rows). A `<span>`, its tooltip naming what it cites.
 *
 * Every control is a native `<button>`: Tab reaches it, Enter and Space press
 * it, and the stylesheet gives it a visible focus. A phrase is underlined, a
 * citation in the strip is a bordered chip: the look is never colour alone.
 * Its accessible name is its own words, or `label` where the visible text is
 * not the phrase (the strip's numbered citation).
 */
import type { ComponentPropsWithoutRef } from 'react';
import type { PointingHandlers } from '../panels/pointedRef.js';
import { bothHandlers, type LinkedPhrase } from './useLinkedPhrases.js';

/** What a citation's press does, or why it has none. */
export type CitedLinkKind = 'seek' | 'apply' | 'pin' | 'broken' | 'words';

/** What a citation names: its target, written as `data-ref-commit`, `data-ref-bookmark` or `data-ref-saved`. */
export interface CitedTarget {
  readonly commit?: string;
  readonly bookmark?: string;
  readonly saved?: string;
}

export interface CitedLinkParts {
  readonly kind: CitedLinkKind;
  readonly ref: CitedTarget;
  /** The place's own look: `vzf-phrase …` in words, `vzf-story-cite …` in the strip. */
  readonly className: string;
  /** The tooltip: what the citation reaches, or why it reaches nothing. */
  readonly title?: string;
  /** Read after the name (`aria-description`). On a `seek` the linked phrase's own words follow it; on an `apply` it replaces them. */
  readonly description?: string;
  /** The name, where the visible text is not the phrase (`aria-label`). */
  readonly label?: string;
  /** The session's check of the ref, where one is served (`data-check`). */
  readonly check?: string;
  /** The cursor stands at the commit it cites (`aria-current`). */
  readonly here?: boolean;
  /** `seek` and `apply`: the press. */
  readonly onPress?: () => void;
  /** The text's pointing (`ProseText` · `usePointedRef`): told the host, never an act. */
  readonly pointing?: PointingHandlers;
  /** The phrase linked to the charts (`useLinkedPhrases`); `pin` needs its `pin`. */
  readonly linked?: LinkedPhrase;
}

/** What a citation's element wears. */
export type CitedLinkProps = ComponentPropsWithoutRef<'button'> & {
  readonly 'data-vzf-link': CitedLinkKind;
  readonly 'data-vzf-seek'?: '';
  readonly 'data-ref-commit'?: string;
  readonly 'data-ref-bookmark'?: string;
  readonly 'data-ref-saved'?: string;
  readonly 'data-check'?: string;
  readonly 'data-hovered'?: 'all' | 'some';
  readonly 'aria-description'?: string;
};

/** What a `pin` whose rows are being read again says: the same button, lighting nothing until they arrive. */
export const ROWS_BEING_READ = 'its rows are being read for this moment: it lights nothing and a press does nothing until they are';

/** The element a citation is: a `<button>` for a press, a `<span>` for none. */
export function citedLinkTag(kind: CitedLinkKind): 'button' | 'span' {
  return kind === 'broken' || kind === 'words' ? 'span' : 'button';
}

/**
 * The props of a citation's element (its tag is {@link citedLinkTag}). A host
 * that draws its own element spreads them; `CitedLink` draws them.
 */
export function citedLink(parts: CitedLinkParts): CitedLinkProps {
  const { kind, ref, className, title, label, check, linked } = parts;
  const base = {
    className,
    'data-vzf-link': kind,
    'data-ref-commit': ref.commit,
    'data-ref-bookmark': ref.bookmark,
    'data-ref-saved': ref.saved,
    'data-check': check,
    title,
  } as const;
  if (kind === 'broken' || kind === 'words') return base;
  if (kind === 'pin') {
    const pin = linked!.pin!;
    const reading = linked!.reading === true;
    const say = (w: string | undefined): string | undefined => (w === undefined || !reading ? w : `${w}; ${ROWS_BEING_READ}`);
    return {
      ...base,
      type: 'button',
      title: say(title),
      'aria-label': label,
      ...linked!.handlers,
      onClick: pin.onClick,
      onKeyDown: pin.onKeyDown,
      'aria-pressed': pin['aria-pressed'],
      'aria-disabled': reading ? true : undefined,
      'data-hovered': linked!['data-hovered'],
      'aria-description': say(parts.description),
    };
  }
  return {
    ...base,
    type: 'button',
    'data-vzf-seek': kind === 'seek' ? '' : undefined,
    'aria-label': label,
    'aria-current': parts.here === true ? 'true' : undefined,
    onClick: parts.onPress,
    ...bothHandlers(parts.pointing, linked?.handlers),
    'data-hovered': linked?.['data-hovered'],
    // a seek: the place's own words, then what the charts draw of its moment's rows (a step in a story carries both);
    // an apply: the place's words when it gives them, else the linked words, as before
    'aria-description': kind === 'seek' ? joined(parts.description, linked?.['aria-description']) : (parts.description ?? linked?.['aria-description']),
  };
}

/** Two descriptions in one, `; ` between them; `undefined` when neither is given. */
function joined(a: string | undefined, b: string | undefined): string | undefined {
  return a === undefined ? b : b === undefined ? a : `${a}; ${b}`;
}
