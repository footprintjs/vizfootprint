/**
 * A CITATION ON THE STAGE — the strip's numbered citation (`StoryCite`) and the
 * controls both it and the beat's words (`./StoryWords.tsx`) draw a ref as.
 *
 * Every ref a section carries is one of these, drawn by the library's one
 * citation element (`vizfootprint/ui` · `CitedLink`, which owns the element, its
 * attributes and its press — the same one a note's phrase is), wherever the
 * stage draws it:
 *  - LANDED on the spine (a commit, a bookmark): a click-to-seek button, marked
 *    `data-vzf-seek` (it only navigates; it never acts). Linked, its pointer
 *    and focus light the rows the selection in force at that moment picks, and
 *    it is marked when the charts point at them; its press stays the seek.
 *  - A SAVED SELECTION, linked (`linking`): a TOGGLE BUTTON (WAI-ARIA button
 *    pattern, `aria-pressed`) whose pointer and focus light the rows it holds on
 *    the dashboard's one hover, whose press pins that lighting, and which is
 *    marked `all` or `some` when the charts point at its rows (`LinkedPhrase`).
 *    It sends nobody anywhere: a picture stands at no moment.
 *  - Anything else — a saved selection not linked, or one whose rows the session
 *    refused — is no control at all: its words, with a tooltip saying why.
 *  - A ref the story DROPPED is a broken link: its words with the sentence
 *    beside them (`./StoryWords.tsx`); the strip says it once, as a line.
 */
import type { JSX } from 'react';
import { CitedLink } from 'vizfootprint/ui';
import type { LinkedPhrase, PhrasePin } from 'vizfootprint/ui';
import { refName } from 'vizfootprint/ui/story';
import type { StoryRef, StoryRefAt } from 'vizfootprint/ui/story';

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

interface StoryCiteProps {
  readonly n: number;
  readonly cite: StoryRef;
  readonly onGoToRef: (ref: StoryRef, at: StoryRefAt) => void;
  /** The citation linked to the charts: its hover voice, look and words. Absent = a saved selection is a name only, a landed one a seek only. */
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
  const ref = { commit: cite.commit, bookmark: cite.bookmark, saved: cite.saved };
  const words = (
    <>
      <span className="vzf-story-cite-n">{n}</span>
      {named}
    </>
  );
  if (at === undefined) {
    if (pressable(linked)) {
      return <CitedLink link={{ kind: 'pin', ref, className: 'vzf-story-cite vzf-story-cite-nowhere', title: TOGGLE_TITLE, description: [TOGGLE_TITLE, linked['aria-description']].filter((w) => w !== undefined).join('; '), linked }}>{words}</CitedLink>;
    }
    // a citation whose rows could not be read lights nothing, so a press would do nothing: no button — its tooltip says why
    const refused = linked?.['aria-description'];
    return <CitedLink link={{ kind: 'words', ref, className: 'vzf-story-cite vzf-story-cite-nowhere', title: refused === undefined ? NOWHERE : `${NOWHERE}; ${refused}` }}>{words}</CitedLink>;
  }
  const go = goToWords(cite);
  return <CitedLink link={{ kind: 'seek', ref, className: 'vzf-story-cite vzf-story-anchor', title: go, label: go, onPress: () => onGoToRef(cite, at), linked }}>{words}</CitedLink>;
}
