/**
 * `<PhraseLink>` — a cited phrase that IS its own link.
 *
 * The phrase's own words are the control: a real `<button>`, so Tab reaches it
 * and Enter or Space acts, as on any button. What it does is what the ref
 * does: a commit asks `onSeek`, a bookmark `onBookmark`, a saved selection
 * `onSaved` (each handed the ID). ONLY a click, Enter or Space acts. Pointing
 * at the phrase or focusing it never moves the cursor — the screen is shared
 * with an agent, and a cursor that followed the pointer would move under it;
 * it may only tell the host through `onPoint(ref)` (and `onPoint(null)` when
 * the pointer or the focus leaves), so a host can light up the cited chart.
 *
 * What the record says about the phrase is shown in WORDS beside it, from the
 * check the session served on the ref (`./phraseCheck.ts`, never recomputed
 * here), inside the control so its one accessible name carries the phrase and
 * the sentence. A target that is not held, or not on the words' path, leaves
 * the phrase as plain words with its sentence: nothing to go to. The phrase is
 * marked "here" (`aria-current="true"`) when the cursor stands at its cited
 * commit. Nothing is announced when a check changes: the sentence is part of
 * the name, read when a reader reaches it.
 *
 * A commit or bookmark phrase carries `data-vzf-seek` (it only navigates, so
 * Present mode leaves it working); a saved-selection phrase applies a
 * selection, an act, and is deliberately unmarked.
 */
import type { JSX, ReactNode } from 'react';
import type { ProseRefView } from '../adapter/types.js';
import { citedWords, phraseCheck } from './phraseCheck.js';

export interface PhraseLinkProps {
  /** The ref the phrase cites (named `cited`: React keeps `ref` for itself). */
  readonly cited: ProseRefView;
  /** The phrase's words, as the text draws them. Rendered as given, never as HTML. */
  readonly children: ReactNode;
  /** The commit the cursor stands at: the phrase is marked "here" when its cited position is that commit. */
  readonly cursor?: string | null;
  /** Words for a commit (e.g. its label and intent), shown as the control's tooltip. */
  readonly describeCommit?: (commitId: string) => string | undefined;
  readonly onSeek?: (commitId: string) => void;
  readonly onBookmark?: (bookmarkId: string) => void;
  readonly onSaved?: (savedId: string) => void;
  /** The pointer or the focus is on the phrase (`null`: it left). Never an act and never a seek. */
  readonly onPoint?: (cited: ProseRefView | null) => void;
}

export function PhraseLink({ cited, children, cursor, describeCommit, onSeek, onBookmark, onSaved, onPoint }: PhraseLinkProps): JSX.Element {
  const look = phraseCheck(cited);
  const sentence = look.sentence !== undefined ? <span className="vzf-phrase-status"> ({look.sentence})</span> : null;
  const targets = { 'data-ref-commit': cited.commit, 'data-ref-bookmark': cited.bookmark, 'data-ref-saved': cited.saved, 'data-check': look.tone };
  if (!look.linked) {
    return (
      <span className="vzf-phrase vzf-phrase-plain" {...targets}>
        {children}
        {sentence}
      </span>
    );
  }
  // the tooltip names what a click reaches: a commit with its label (or the host's words for it), a bookmark or a saved selection by the name it carried
  const words = cited.commit !== undefined ? (cited.label ?? describeCommit?.(cited.commit)) : undefined;
  const title = cited.commit !== undefined ? `commit ${citedWords(cited)}${words !== undefined ? `: ${words}` : ''}` : citedWords(cited);
  const here = look.position !== undefined && look.position === cursor;
  const go = (): void => {
    if (cited.commit !== undefined) onSeek?.(cited.commit);
    else if (cited.saved !== undefined) onSaved?.(cited.saved);
    else if (cited.bookmark !== undefined) onBookmark?.(cited.bookmark);
  };
  const point = (): void => onPoint?.(cited);
  const leave = (): void => onPoint?.(null);
  return (
    <button
      type="button"
      className={`vzf-phrase vzf-phrase-${look.tone}${here ? ' vzf-phrase-here' : ''}`}
      {...targets}
      data-vzf-seek={cited.commit !== undefined || cited.bookmark !== undefined ? '' : undefined}
      aria-current={here ? 'true' : undefined}
      title={title}
      onClick={go}
      onPointerEnter={point}
      onPointerLeave={leave}
      onFocus={point}
      onBlur={leave}
    >
      {children}
      {sentence}
    </button>
  );
}
