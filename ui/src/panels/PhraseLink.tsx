/**
 * `<PhraseLink>` — a cited phrase that IS its own link.
 *
 * The phrase's own words are the control: a real `<button>`, so Tab reaches it
 * and Enter or Space acts, as on any button. What it does is what the ref
 * does: a commit asks `onSeek`, a bookmark `onBookmark`, a saved selection
 * `onSaved` (each handed the ID). ONLY a click, Enter or Space acts. Pointing
 * at the phrase or focusing it never moves the cursor — the screen is shared
 * with an agent, and a cursor that followed the pointer would move under it;
 * it may only tell the host. That telling belongs to the TEXT, not the
 * phrase: the text that draws the phrases (`ProseText`) keeps one pointed
 * ref for all of them (`./pointedRef.ts`) and hands each phrase its four
 * handlers through `pointing`; a phrase alone tells nobody.
 *
 * What the record says about the phrase is shown in WORDS beside it, from the
 * check the session served on the ref (`./phraseCheck.ts`, never recomputed
 * here), inside the control so its one accessible name carries the phrase and
 * the sentence. The sentence is its own element (`vzf-phrase-status`) that
 * the stylesheet makes unselectable (`user-select: none`), so copying the text
 * gives the author's words alone. A `cites` sentence that would only repeat
 * the phrase (a `#s2` citing `#s2`) is not drawn: it stays in the name, read
 * once, and hidden from the eye (`vzf-sr-only`). A target that is not held, or
 * not on the words' path, leaves the phrase as plain words with its sentence:
 * nothing to go to. Nothing is announced when a check changes: the sentence
 * is part of the name, read when a reader reaches it.
 *
 * "Here" (`aria-current="true"`) marks a COMMIT ref whose commit is `cursor`;
 * a bookmark or saved ref is never marked. `cursor` is for a host that keeps
 * words on screen while the cursor moves (a reply panel); the built-in note,
 * caption and summary never light it, because their words exist only at or
 * after the commit that wrote them, which comes after everything they cite.
 *
 * A commit or bookmark phrase carries `data-vzf-seek` (it only navigates, so
 * Present mode leaves it working); a saved-selection phrase applies a
 * selection, an act, and is deliberately unmarked.
 */
import type { JSX, ReactNode } from 'react';
import type { ProseRefView } from '../adapter/types.js';
import { citedWords, phraseCheck } from './phraseCheck.js';
import type { PointingHandlers } from './pointedRef.js';
import { bothHandlers } from '../linkedPhrases/useLinkedPhrases.js';
import type { LinkedPhrase } from '../linkedPhrases/useLinkedPhrases.js';

export interface PhraseLinkProps {
  /** The ref the phrase cites (named `cited`: React keeps `ref` for itself). */
  readonly cited: ProseRefView;
  /** The phrase's words, as the text draws them. Rendered as given, never as HTML. */
  readonly children: ReactNode;
  /** The phrase as the reader sees it, when `children` is not a plain string (marked-up words): used only to keep the status from repeating it. */
  readonly words?: string;
  /** The commit the cursor stands at, for a host that keeps words on screen while it moves: a commit phrase citing it is marked "here". */
  readonly cursor?: string | null;
  /** Words for a commit (e.g. its label and intent), shown as the control's tooltip. */
  readonly describeCommit?: (commitId: string) => string | undefined;
  readonly onSeek?: (commitId: string) => void;
  readonly onBookmark?: (bookmarkId: string) => void;
  readonly onSaved?: (savedId: string) => void;
  /** The handlers of the text that keeps the pointing (`usePointedRef`, `./pointedRef.ts`). Never an act and never a seek. */
  readonly pointing?: PointingHandlers;
  /** The phrase linked to the charts (`../linkedPhrases` · `useLinkedPhrases`): its hover voice, its look and its words. Absent = not linked. */
  readonly linked?: LinkedPhrase;
}

export function PhraseLink({ cited, children, words, cursor, describeCommit, onSeek, onBookmark, onSaved, pointing, linked }: PhraseLinkProps): JSX.Element {
  const look = phraseCheck(cited, words ?? (typeof children === 'string' ? children : undefined));
  const sentence = look.sentence !== undefined ? <span className={look.echo ? 'vzf-phrase-status vzf-sr-only' : 'vzf-phrase-status'}> ({look.sentence})</span> : null;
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
  const about = cited.commit !== undefined ? (cited.label ?? describeCommit?.(cited.commit)) : undefined;
  const title = cited.commit !== undefined ? `commit ${citedWords(cited)}${about !== undefined ? `: ${about}` : ''}` : citedWords(cited);
  const here = look.position !== undefined && look.position === cursor;
  const go = (): void => {
    if (cited.commit !== undefined) onSeek?.(cited.commit);
    else if (cited.saved !== undefined) onSaved?.(cited.saved);
    else if (cited.bookmark !== undefined) onBookmark?.(cited.bookmark);
  };
  return (
    <button
      type="button"
      className={`vzf-phrase vzf-phrase-${look.tone}${here ? ' vzf-phrase-here' : ''}`}
      {...targets}
      data-vzf-seek={cited.commit !== undefined || cited.bookmark !== undefined ? '' : undefined}
      aria-current={here ? 'true' : undefined}
      title={title}
      onClick={go}
      {...bothHandlers(pointing, linked?.handlers)}
      data-hovered={linked?.['data-hovered']}
      aria-description={linked?.['aria-description']}
    >
      {children}
      {sentence}
    </button>
  );
}
