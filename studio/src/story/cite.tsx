/**
 * A CITATION ON THE STAGE — the strip's numbered citation (`StoryCite`) and the
 * controls both it and the beat's words (`./StoryWords.tsx`) draw a ref as.
 *
 * Every ref a section carries is one of three things, and is drawn the same way
 * wherever the stage draws it:
 *  - LANDED on the spine (a commit, a bookmark): a click-to-seek button, marked
 *    `data-vzf-seek` (it only navigates; it never acts). It lights nothing: a
 *    commit is a moment and a bookmark names one, neither is a set of rows.
 *  - A SAVED SELECTION, linked (`linking`): a TOGGLE BUTTON (WAI-ARIA button
 *    pattern, `aria-pressed`) whose pointer and focus light the rows it holds on
 *    the dashboard's one hover, whose press pins that lighting, and which is
 *    marked `all` or `some` when the charts point at its rows (`LinkedPhrase`).
 *    It sends nobody anywhere: a picture stands at no moment.
 *  - Anything else — a saved selection not linked, or one whose rows the session
 *    refused — is no control at all: its words, with a tooltip saying why.
 */
import type { ComponentPropsWithoutRef } from 'react';
import type { LinkedPhrase, PhrasePin } from 'vizfootprint-ui';
import { refName } from 'vizfootprint-ui/story';
import type { StoryRef, StoryRefAt } from 'vizfootprint-ui/story';

/** What a saved selection's citation is, in words: logic, standing at no moment on the spine. */
export const NOWHERE = 'cited, and it stands at no moment on this spine — a saved picture is logic, not a step';

/** What a press on a linked saved selection does. */
export const PIN_HINT = 'press to keep its rows lit, press again or Escape to let go';

/** A linked strip citation's tooltip: what it is, then what a press does. */
const TOGGLE_TITLE = `${NOWHERE}; ${PIN_HINT}`;

/** Where a landed citation sends a reader, in words. */
export const goToWords = (cite: StoryRef): string => `go to where "${refName(cite)}" stands in this story`;

/** A linked phrase that lights rows, so a press can pin them. */
export type Pressable = LinkedPhrase & { readonly pin: PhrasePin };

/** Whether the linked phrase lights rows — only then is it a button: a press on one that lights nothing would do nothing. */
export const pressable = (linked: LinkedPhrase | undefined): linked is Pressable => linked?.pin !== undefined;

interface SavedToggleParts {
  readonly className: string;
  /** The tooltip — what the citation is and what a press does. */
  readonly title: string;
  /** Its `aria-description`, which reads the tooltip first, so the title is never hidden by it. */
  readonly described: string;
  readonly linked: Pressable;
  /** The saved selection's id, as `data-ref-saved` — where the citation is a phrase among words, as a note's is. */
  readonly saved?: string;
}

/** What a `<button>` wears as a saved selection's toggle. */
export type SavedToggleProps = ComponentPropsWithoutRef<'button'> & {
  readonly 'data-ref-saved'?: string;
  readonly 'data-hovered'?: 'all' | 'some';
  readonly 'aria-description': string;
};

/** What a citation whose rows are being read again says: it stays the same button, disabled, lighting nothing. */
export const READING = 'its rows are being read for this moment: it lights nothing and a press does nothing until they are';

/**
 * A linked saved selection: the toggle button that lights its rows while
 * pointed at or focused, and pins them when pressed. While its rows are read
 * again (the cursor moved) it is the SAME button, `aria-disabled` and saying
 * so — focus stays on it, and a pin on it stays its own (`aria-pressed`).
 *
 * It is the PROPS of a `<button>`, never a component of its own: a host draws
 * `<button {...savedToggle(…)}>` in the same place it draws a seek's
 * `<button>`, so when the citation at one place changes kind (the strip at the
 * next beat: a saved selection where a commit was), React keeps the element
 * and the focus on it. A component there would be another element type, so
 * React would remount it and focus would drop to the page.
 */
export function savedToggle({ className, title, described, linked, saved }: SavedToggleParts): SavedToggleProps {
  const { pin } = linked;
  const reading = linked.reading === true;
  return {
    type: 'button',
    className,
    'data-ref-saved': saved,
    title: reading ? `${title}; ${READING}` : title,
    ...linked.handlers,
    onClick: pin.onClick,
    onKeyDown: pin.onKeyDown,
    'aria-pressed': pin['aria-pressed'],
    'aria-disabled': reading ? true : undefined,
    'data-hovered': linked['data-hovered'],
    'aria-description': reading ? `${described}; ${READING}` : described,
  };
}

interface StoryCiteProps {
  readonly n: number;
  readonly cite: StoryRef;
  readonly onGoToRef: (ref: StoryRef, at: StoryRefAt) => void;
  /** A saved selection's citation linked to the charts: its hover voice, look and words. Absent = a name only. */
  readonly linked?: LinkedPhrase;
}

/**
 * One citation in the strip: its number, the words the library already names it
 * by (`refName` — the writer's own label, else the id), and, when the story
 * landed it, a click that moves the stage to where the claim stands.
 *
 * A citation the story landed NOWHERE keeps its name and gets no anchor. That
 * is a saved picture: dashboard-wide logic, standing at no moment on the spine,
 * so there is nowhere honest to send anyone and a link would only pretend.
 * Linked (`linked`), it is a {@link savedToggle} button, named by its visible number
 * and name, described by its visible tooltip's words followed by what the views
 * draw. It is never recorded — in the story lens it is not an act. A linked
 * citation whose rows the session refused lights nothing, so it stays the name,
 * its tooltip adding the session's sentence.
 */
export function StoryCite({ n, cite, onGoToRef, linked }: StoryCiteProps): JSX.Element {
  const named = refName(cite);
  const at = cite.at;
  if (at === undefined) {
    if (pressable(linked)) {
      return (
        <button {...savedToggle({ className: 'vzf-story-cite vzf-story-cite-nowhere', title: TOGGLE_TITLE, described: [TOGGLE_TITLE, linked['aria-description']].filter((w) => w !== undefined).join('; '), linked })}>
          <span className="vzf-story-cite-n">{n}</span>
          {named}
        </button>
      );
    }
    // a citation whose rows could not be read lights nothing, so a press would do nothing: no button — its tooltip says why
    const refused = linked?.['aria-description'];
    return (
      <span className="vzf-story-cite vzf-story-cite-nowhere" title={refused === undefined ? NOWHERE : `${NOWHERE}; ${refused}`}>
        <span className="vzf-story-cite-n">{n}</span>
        {named}
      </span>
    );
  }
  const words = goToWords(cite);
  return (
    <button
      type="button"
      className="vzf-story-cite vzf-story-anchor"
      data-vzf-seek=""
      data-ref-commit={cite.commit}
      data-ref-bookmark={cite.bookmark}
      title={words}
      aria-label={words}
      onClick={() => onGoToRef(cite, at)}
    >
      <span className="vzf-story-cite-n">{n}</span>
      {named}
    </button>
  );
}
