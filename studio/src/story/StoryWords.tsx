/**
 * A BEAT'S WORDS, WITH THEIR CITATIONS AS CONTROLS — what the reader reads in
 * the scroll lens's flow, beside the pinned charts.
 *
 * The post prints a section's words as Markdown (`bodyMd`), and Markdown text
 * cannot carry a hover. So for a section whose words cite anything, the stage
 * leaves those words out of the Markdown it hands the lens (`storyBody`'s
 * `drawn`) and draws them here instead, from the words the section shows
 * (`bookmarks[i].words`, in `STORY_SLOTS` order) and the refs it carries, whose
 * spans count in exactly those words. Each cited phrase is the control its ref
 * is (`./cite.tsx`), the same as in the strip under the charts:
 *  - a phrase citing a SAVED SELECTION, linked, lights the rows it holds on
 *    every chart while pointed at or focused, pins them when pressed, and is
 *    marked `all` or `some` when the charts point at its rows; its tooltip and
 *    its `aria-description` say what each view draws of them, rows the live
 *    filter removed included;
 *  - a phrase citing a COMMIT or a BOOKMARK the story landed is a click-to-seek
 *    button (`data-vzf-seek`) that moves the stage there; linked, pointing at
 *    it or focusing it lights the rows the selection in force at that moment
 *    picks, and it is marked when the charts point at them (a moment with no
 *    selection in force lights nothing and says so);
 *  - a phrase whose ref the story DROPPED is a broken link: the author's words
 *    with the sentence that says why drawn beside them (`storyDroppedNote`),
 *    never a control;
 *  - a saved selection not linked, or whose rows were refused, stays words,
 *    with a tooltip saying why, and lights nothing.
 *
 * The words of ONE text are drawn by `CitedWords`, which the notes told at a beat
 * (`./StoryNotes.tsx`) draw through too, so a note's phrase and a beat's phrase
 * are the same control.
 *
 * Every cursor move asks the session for a saved phrase's rows again. While it
 * answers, the phrase stays the SAME button — `aria-disabled`, lighting
 * nothing and saying so (`vizfootprint/ui` · `ROWS_BEING_READ`, worded by the
 * one link element, `citedLink`) — so focus never drops and a
 * Tab walk keeps its place. A PIN lasts while its section is the active beat
 * (`active`): staying on it keeps the pin (re-pinned to the new rows when they
 * arrive); scrolling to another section's beat ends this text's moment, which
 * lets the pin go and forgets the pointer and focus its phrases held, so the
 * focus a click left here does not light later beats. Becoming the active beat
 * does nothing: a focus a Tab just put on one of these phrases, or a pointer
 * resting on one, stays lit.
 *
 * The words are one TEXT, so one hover voice (`useLinkedPhrases`), separate
 * from the strip's. Marks are cut the way `ProseText` cuts them (`marksBetween`:
 * `**bold**` and `` `code` `` against the whole text's map), so a span inside a
 * pair of asterisks still reads bold. Nothing here records anything: a hover,
 * a pin and a seek are not acts.
 */
import type { JSX, ReactNode } from 'react';
import { CitedLink, marksBetween, pieces, useLinkedPhrases, type CitedTarget, type LinkedPhrase, type PhraseLinking } from 'vizfootprint/ui';
import { STORY_SLOTS, refName, storyDroppedNote } from 'vizfootprint/ui/story';
import type { StoryBookmark, StoryDroppedRef, StoryRef, StoryRefAt, StorySection } from 'vizfootprint/ui/story';
import { PIN_HINT, goToWords, pressable } from './cite.js';

export interface StoryWordsProps {
  /** The bookmark the section was built from — its `words`, by slot. */
  readonly bookmark: StoryBookmark;
  /** The section — the refs its words carry, landed, and the ones the story dropped. */
  readonly section: StorySection;
  readonly onGoToRef: (ref: StoryRef, at: StoryRefAt) => void;
  /** The page's linking of saved selections and steps to the charts. Absent = a saved phrase is words only, a step phrase a seek only. */
  readonly linking: PhraseLinking | undefined;
  /** Whether this section is the active beat: when it stops being so, a pin on a phrase is let go and held focus is forgotten. */
  readonly active: boolean;
}

export function StoryWords({ bookmark, section, onGoToRef, linking, active }: StoryWordsProps): JSX.Element {
  // the beat's words are one text: one hover voice for its phrases; its moment is its section being the active beat
  const linked = useLinkedPhrases(linking, { active });
  return (
    <div className="vzf-story-words-drawn" data-vzf="story-words-drawn">
      {STORY_SLOTS.map((slot) => {
        const words = bookmark.words[slot];
        if (words === undefined) return null;
        return (
          <p key={slot} className="vzf-story-words-slot" data-slot={slot}>
            <CitedWords words={words} slot={slot} refs={section.refs} dropped={section.dropped} voice={slot} linked={linked} onGoToRef={onGoToRef} />
          </p>
        );
      })}
    </div>
  );
}

/** A text's voice: the linked look of one cited phrase (a saved selection, a step or a bookmark), by its key in that text (`useLinkedPhrases`). */
export type PhraseVoice = (key: string, cites: string | CitedTarget | undefined) => LinkedPhrase | undefined;

export interface CitedWordsProps {
  /** The words, as the record holds them. */
  readonly words: string;
  /** Which slot they are: only the refs of that slot are theirs. */
  readonly slot: string;
  /** The refs landed on the spine; a span counts in `words`. */
  readonly refs: readonly StoryRef[] | undefined;
  /** The refs the story dropped, with their reasons; a span counts in `words`. */
  readonly dropped: readonly StoryDroppedRef[] | undefined;
  /** The prefix that makes each phrase's key unique in its text's voice. */
  readonly voice: string;
  readonly linked: PhraseVoice;
  readonly onGoToRef: (ref: StoryRef, at: StoryRefAt) => void;
}

/**
 * ONE TEXT'S WORDS, each cited phrase the control its ref is — the one way the
 * stage draws cited words, whoever wrote them: the dashboard's words at a beat
 * (`StoryWords`) and each note told there (`./StoryNotes.tsx`). React writes the
 * words as text, so nothing in them is markup.
 */
export function CitedWords({ words, slot, refs, dropped, voice, linked, onGoToRef }: CitedWordsProps): JSX.Element {
  const cited: Cited[] = [...(refs ?? []).filter((r) => r.slot === slot).map((landed) => ({ landed })), ...(dropped ?? []).filter((r) => r.slot === slot).map((d) => ({ dropped: d }))];
  const marked = (from: number, to: number): ReactNode =>
    marksBetween(words, from, to).map((mark, i) => (mark.kind === 'bold' ? <strong key={i}>{mark.text}</strong> : mark.kind === 'code' ? <code key={i}>{mark.text}</code> : <span key={i}>{mark.text}</span>));
  return (
    <>
      {pieces(words, cited.map((c) => ('landed' in c ? c.landed : c.dropped))).map((piece, i) => {
        const one = cited[piece.index]; // a plain piece's index is -1, so it cites nothing
        if (one === undefined) return <span key={i}>{marked(piece.from, piece.to)}</span>;
        return (
          <Phrase key={i} cited={one} onGoToRef={onGoToRef} linked={'landed' in one ? linked(`${voice}:${String(piece.index)}`, one.landed) : undefined}>
            {marked(piece.from, piece.to)}
          </Phrase>
        );
      })}
    </>
  );
}

/** One ref of a slot's words: landed on the spine, or dropped with its reason. */
type Cited = { readonly landed: StoryRef } | { readonly dropped: StoryDroppedRef };

interface PhraseProps {
  readonly cited: Cited;
  readonly onGoToRef: (ref: StoryRef, at: StoryRefAt) => void;
  readonly linked: LinkedPhrase | undefined;
  readonly children: ReactNode;
}

/** The look every cited phrase in the words wears: the library's phrase, in the story's words; one that is no control is plain. */
const LOOK = 'vzf-phrase vzf-story-phrase';
const PLAIN = 'vzf-phrase vzf-phrase-plain vzf-story-phrase';

/** One cited phrase in the words: the control its ref is, around the author's own words (`CitedLink`, the one element a note's phrase is too). */
function Phrase({ cited, onGoToRef, linked, children }: PhraseProps): JSX.Element {
  if ('dropped' in cited) {
    // the story declined to vouch for it: a broken link — its words, and beside them the one sentence that says why
    const ref = cited.dropped;
    return (
      <CitedLink link={{ kind: 'broken', ref: { commit: ref.commit, bookmark: ref.bookmark, saved: ref.saved }, className: PLAIN }} sentence={storyDroppedNote([ref])}>
        {children}
      </CitedLink>
    );
  }
  const ref = cited.landed;
  const target = { commit: ref.commit, bookmark: ref.bookmark, saved: ref.saved };
  const at = ref.at;
  if (at !== undefined) {
    const words = goToWords(ref);
    return (
      <CitedLink link={{ kind: 'seek', ref: target, className: LOOK, title: words, description: words, onPress: () => onGoToRef(ref, at), linked }}>
        {children}
      </CitedLink>
    );
  }
  const about = `the saved selection "${refName(ref)}"`;
  if (pressable(linked)) {
    // the tooltip says what the views draw of its rows too, so a sighted reader is told the rows a filter removed
    const title = [`${about}: pointing lights its rows on the charts; ${PIN_HINT}`, linked['aria-description']].filter((w) => w !== undefined).join('; ');
    return (
      <CitedLink link={{ kind: 'pin', ref: target, className: LOOK, title, description: title, linked }}>
        {children}
      </CitedLink>
    );
  }
  // not linked, or its rows were refused: it lights nothing, so it is words, its tooltip saying why
  const refused = linked?.['aria-description'];
  return (
    <CitedLink link={{ kind: 'words', ref: target, className: PLAIN, title: refused === undefined ? about : `${about}; ${refused}` }}>
      {children}
    </CitedLink>
  );
}
