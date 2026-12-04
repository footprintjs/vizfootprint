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
 *  - a `not-checked` whose reason this build does not know says "not checked"
 *    and guesses nothing more (a reason is looked up among the table's OWN
 *    keys, so `constructor` or `__proto__` is a reason it does not know);
 *  - a `cites` sentence that would only repeat the phrase (a `#s2` that cites
 *    `#s2`) is `echo`: read in the phrase's name, not drawn a second time.
 *
 * "Here" belongs to a commit ref alone: `position` is the ref's own commit,
 * never a check's `at` (a bookmark or saved ref names no commit of its own).
 */
import type { ClaimCheckView, ProseRefView } from '../adapter/types.js';

/** Why a count was not read, one short phrase per reason the session lists (`NOT_CHECKED_REASONS`). */
export const REASON_WORDS: Readonly<Record<NonNullable<ClaimCheckView['reason']>, string>> = {
  limit: 'more claims than one read checks',
  'data-replaced': 'the data was replaced since',
  'version-incomparable': 'a version was named with the 3.x check and cannot be compared',
  'version-unknown': 'which data it was true of is not recorded',
  computed: 'it counts a computed table or column',
  unreadable: 'the count could not be read',
  'claim-not-read': 'the claim is not in a form the library reads',
  'table-missing': 'the table it counts is not held, or not named',
  'relation-filter': 'a filter reaches the table through a relation',
};

/** How a phrase looks beside its words: the session's status, or `quiet` when the ref carries no check. */
export type PhraseTone = ClaimCheckView['status'] | 'quiet';

export interface PhraseCheck {
  /** False when the cited target is not held or not on the words' path: the phrase is then plain words, not a control. */
  readonly linked: boolean;
  /** The words about the record, or undefined when the ref carries no check. */
  readonly sentence?: string;
  readonly tone: PhraseTone;
  /** The commit a commit ref names — the only position a phrase can stand "here" at. Absent for a bookmark or saved ref. */
  readonly position?: string;
  /** True when the sentence would only repeat the phrase's own words: the phrase's name still says it, the screen does not. */
  readonly echo?: true;
}

/** The thing a ref cites, in words: a commit by its id, a bookmark or a saved selection by the name it carried (else its id). */
export function citedWords(ref: ProseRefView): string {
  if (ref.commit !== undefined) return `#${ref.commit}`;
  const named = ref.label ?? ref.saved ?? ref.bookmark ?? '';
  return ref.saved !== undefined ? `saved selection "${named}"` : `bookmark "${named}"`;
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
      return { linked: true, tone: 'differs', sentence: check.recorded !== undefined ? `record holds ${String(check.recorded)} at ${where}` : `the record differs at ${where}`, ...at };
    case 'cites':
      return { linked: true, tone: 'cites', sentence: `cites ${where}`, ...at, ...(words === where ? { echo: true as const } : {}) };
    case 'not-held':
      return { linked: false, tone: 'not-held', sentence: `cited ${citedWords(ref)}, not held` };
    case 'off-branch':
      return { linked: false, tone: 'off-branch', sentence: `cites ${where}, on another path` };
    default: {
      // `not-checked`, and any status a host hands over by hand that this build does not know
      const reason = check.reason !== undefined && Object.hasOwn(REASON_WORDS, check.reason) ? REASON_WORDS[check.reason] : undefined;
      return { linked: true, tone: 'not-checked', sentence: reason !== undefined ? `not checked: ${reason}` : 'not checked', ...at };
    }
  }
}
