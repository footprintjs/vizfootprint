/**
 * WHAT A CITED PHRASE SAYS ABOUT THE RECORD — the words for a ref's check, in
 * one table, and whether the phrase stays a link.
 *
 * The check is the session's (`src/session/claims/README.md`), derived at
 * every read and served on the ref; this reads it and computes nothing. Every
 * sentence is short, plain and true in every case it can appear in:
 *  - only `holds` says "holds at"; a number the record holds is printed only
 *    for `holds` and `differs`, and only as the record served it;
 *  - a ref with NO check (a record with no claim, an older wire) says nothing
 *    about the record: missing is shown as missing, never as "holds";
 *  - a `not-checked` whose reason this build does not know says "reason not stated"
 *    without printing the wire value. With no supplied reason it just says
 *    "not checked";
 *  - a `cites` sentence that would only repeat the phrase (a `#s2` that cites
 *    `#s2`) is `echo`: read in the phrase's name, not drawn a second time.
 *
 * A bookmark or saved selection is NAMED by the name the session holds for it
 * now, else the name its ref carried; with neither, by its kind beside its id —
 * never the bare id, which reads like a name and is not one.
 *
 * A bookmark on another path stays a link: a bookmark is a named position on
 * ANY path, so pressing it moves there; the sentence beside it says it is on
 * another path. A COMMIT on another path is a broken link (the words cite a
 * moment of a lineage they were not written on).
 *
 * "Here" belongs to a commit ref alone: `position` is the ref's own commit,
 * never a check's `at` (a bookmark or saved ref names no commit of its own).
 */
import { NOT_CHECKED_REASONS } from 'vizfootprint/prose';
import { numberText } from '../primitives/amount.js';
import { REASON_WORDS } from './reasonWords.js';
import type { ClaimCheckView, ProseRefView } from '../adapter/types.js';

/** How a phrase looks beside its words: the session's status, or `quiet` when the ref carries no check. */
export type PhraseTone = ClaimCheckView['status'] | 'quiet';

export interface PhraseCheck {
  /** False when the cited target is not held, or is a commit not on the words' path: the phrase is then plain words, not a control. */
  readonly linked: boolean;
  /** The words about the record, or undefined when the ref carries no check. */
  readonly sentence?: string;
  readonly tone: PhraseTone;
  /** The commit a commit ref names — the only position a phrase can stand "here" at. Absent for a bookmark or saved ref. */
  readonly position?: string;
  /** True when the sentence would only repeat the phrase's own words: the phrase's name still says it, the screen does not. */
  readonly echo?: true;
}

/** The thing a ref cites, in words: a commit by its id; a bookmark or a saved selection by its name (the session's now, else the one it carried), else its kind beside its id. */
export function citedWords(ref: ProseRefView): string {
  if (ref.commit !== undefined) return `#${ref.commit}`;
  const kind = ref.saved !== undefined ? 'saved selection' : 'bookmark';
  const name = [ref.named, ref.label].find((n) => n !== undefined && n !== '');
  if (name !== undefined) return `${kind} "${name}"`;
  const id = ref.saved ?? ref.bookmark;
  return id === undefined ? kind : `${kind} ${id}`;
}

/** Read one ref's check into what its phrase shows; `words` is the phrase as the reader sees it (used only to spot an echo). */
export function phraseCheck(ref: ProseRefView, words?: string): PhraseCheck {
  const check = ref.check;
  const at = ref.commit !== undefined ? { position: ref.commit } : {};
  if (check === undefined) return { linked: true, tone: 'quiet', ...at };
  const where = check.at !== undefined ? `#${check.at}` : citedWords(ref);
  switch (check.status) {
    case 'holds':
      return { linked: true, tone: 'holds', sentence: `holds at ${where}`, ...at };
    case 'differs':
      return { linked: true, tone: 'differs', sentence: check.recorded !== undefined ? `record holds ${numberText(check.recorded)} at ${where}` : `the record differs at ${where}`, ...at };
    case 'cites':
      return { linked: true, tone: 'cites', sentence: `cites ${where}`, ...at, ...(words === where ? { echo: true as const } : {}) };
    case 'not-held':
      return { linked: false, tone: 'not-held', sentence: `cited ${citedWords(ref)}, not held` };
    case 'off-branch':
      // a bookmark names a position on any path: still a seek, the path said; a commit off the path is a broken link
      return ref.bookmark !== undefined
        ? { linked: true, tone: 'off-branch', sentence: `${citedWords(ref)} is on another path` }
        : { linked: false, tone: 'off-branch', sentence: `cites ${where}, on another path` };
    default: {
      // `not-checked`, and any status a host hands over by hand that this build does not know
      const reason = check.reason === undefined && !check.reasonUnstated ? undefined
        : REASON_WORDS[NOT_CHECKED_REASONS.find(r => r === check.reason) ?? 'unstated'];
      return { linked: true, tone: 'not-checked', sentence: reason !== undefined ? `not checked: ${reason}` : 'not checked', ...at };
    }
  }
}
