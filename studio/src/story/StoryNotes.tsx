/**
 * THE NOTES TOLD AT A BEAT, WITH THEIR CITATIONS AS CONTROLS — drawn in the
 * scroll lens's flow, under the beat's steps, where the post's Markdown prints
 * them as quotes.
 *
 * A note's cited phrases are the same controls the beat's own words are
 * (`./StoryWords.tsx` · `CitedWords`, the library's one `CitedLink`): a phrase
 * citing a saved selection lights its rows on the charts and is marked when the
 * charts point at them, a phrase citing a moment the story landed moves the
 * stage there, and a phrase whose ref the story dropped is a broken link with
 * its reason. Markdown text cannot carry any of that, so for a section whose
 * notes cite anything the stage leaves them out of the Markdown it hands the
 * lens (`storyBody`'s `notesDrawn`) and draws them here.
 *
 * Each note is its own quote: its title in bold, its words, and its byline,
 * all inside one `blockquote`. Every word is React text, so nothing a note says
 * can leave its quote or forge a section marker — the marker lives only in the
 * Markdown, which these words never enter. A note's refs count in its OWN words
 * (`StoryNote.refs`, by slot), so a span never depends on where the note stands.
 *
 * The notes at one beat are one text, so one hover voice; its moment is the
 * section being the active beat, as for the beat's words.
 */
import type { JSX } from 'react';
import { useLinkedPhrases, type PhraseLinking } from 'vizfootprint/ui';
import type { StoryNote, StoryRef, StoryRefAt } from 'vizfootprint/ui/story';
import { CitedWords } from './StoryWords.js';

export interface StoryNotesProps {
  /** The notes told at this beat, oldest first (`StoryBookmark.notes`). */
  readonly notes: readonly StoryNote[];
  readonly onGoToRef: (ref: StoryRef, at: StoryRefAt) => void;
  /** The page's linking of saved selections to the charts. Absent = a saved phrase is words only. */
  readonly linking: PhraseLinking | undefined;
  /** Whether this section is the active beat: when it stops being so, a pin on a phrase is let go and held focus is forgotten. */
  readonly active: boolean;
}

/** Whether a section's notes cite anything — only then does the stage draw them, and leave them out of the Markdown. */
export const notesCite = (notes: readonly StoryNote[] | undefined): boolean => (notes ?? []).some((n) => n.refs !== undefined || n.dropped !== undefined);

export function StoryNotes({ notes, onGoToRef, linking, active }: StoryNotesProps): JSX.Element {
  const linked = useLinkedPhrases(linking, { active });
  return (
    <div className="vzf-story-notes-drawn" data-vzf="story-notes-drawn">
      {notes.map((note) => (
        <blockquote key={note.id} className="vzf-story-note" data-vzf="story-note" data-note={note.id}>
          {note.words.title === undefined ? null : (
            <p className="vzf-story-note-title" data-slot="title">
              <strong>
                <CitedWords words={note.words.title} slot="title" refs={note.refs} dropped={note.dropped} voice={`${note.id}:title`} linked={linked} onGoToRef={onGoToRef} />
              </strong>
            </p>
          )}
          {note.words.caption === undefined ? null : (
            <p className="vzf-story-note-words" data-slot="caption">
              <CitedWords words={note.words.caption} slot="caption" refs={note.refs} dropped={note.dropped} voice={`${note.id}:caption`} linked={linked} onGoToRef={onGoToRef} />
            </p>
          )}
          <p className="vzf-story-note-by">— {note.byline}</p>
        </blockquote>
      ))}
    </div>
  );
}
