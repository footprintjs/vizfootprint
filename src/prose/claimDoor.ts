/**
 * The door rules for a ref's CLAIM (./claim.ts), called by the one prose
 * validator (./validate.ts) for every ref that carries one. Each rule refuses
 * in its own sentence, and no sentence prints text the caller sent.
 */
import { CLAIM_MEASURES, claimFaults, spanDigitsAgree } from './claim.js';
import { PROSE_SENTENCES } from './sentences.js';

/** What the claim rules need from the validator: the ref, its span's text, the tables, and the sentence sink. */
export interface ClaimAtDoor {
  readonly claim: unknown;
  /** The ref cites a saved selection: no position to count at. */
  readonly citesSaved: boolean;
  /** The ref cites a bookmark: a name that can move, so a claim is never made about one. */
  readonly citesBookmark: boolean;
  /** The commit the cited bookmark marks, when the store holds it: printed, so the advice can be followed. */
  readonly bookmarkCommit?: string | undefined;
  /** The words the span covers, when the span is inside the text; absent = the span was refused already. */
  readonly spanText: string | undefined;
  /** The tables a claim may name (the cursor's); absent = not judged (the def door before data). */
  readonly tables: readonly string[] | undefined;
  readonly refuse: (rule: string, template: string, extra?: Record<string, string>) => void;
}

/**
 * Judge one claim: the target (a claim is made about a commit, never about a
 * bookmark or a saved selection), the shape (the shared rule, `./claim.ts` ·
 * `claimFaults`), the digit rule and the table.
 */
export function judgeClaim({ claim, citesSaved, citesBookmark, bookmarkCommit, spanText, tables, refuse }: ClaimAtDoor): void {
  if (citesSaved) refuse('claim-saved', PROSE_SENTENCES.claimSaved);
  if (citesBookmark) {
    if (bookmarkCommit !== undefined) refuse('claim-bookmark', PROSE_SENTENCES.claimBookmarkHeld, { commit: bookmarkCommit });
    else refuse('claim-bookmark', PROSE_SENTENCES.claimBookmark);
  }
  const faults = claimFaults(claim);
  if (faults.includes('claim')) {
    refuse('claim', PROSE_SENTENCES.claim);
    return;
  }
  const { value, table } = claim as Record<string, unknown>;
  if (faults.includes('claim-measure')) refuse('claim-measure', PROSE_SENTENCES.claimMeasure, { measures: CLAIM_MEASURES.join(', ') });
  if (faults.includes('claim-value')) refuse('claim-value', PROSE_SENTENCES.claimValue);
  // no claim-value fault, so `value` is a whole number
  else if (spanText !== undefined && !spanDigitsAgree(spanText, value as number)) refuse('claim-digits', PROSE_SENTENCES.claimDigits, { value: String(value) });
  if (faults.includes('claim-table')) refuse('claim-table', PROSE_SENTENCES.claimTableName);
  else if (tables !== undefined) {
    const list = tables.join(', ');
    if (typeof table === 'string' && !tables.includes(table)) refuse('claim-table', PROSE_SENTENCES.claimTable, { tables: list });
    else if (table === undefined && tables.length > 1) refuse('claim-table', PROSE_SENTENCES.claimTableNeeded, { count: String(tables.length), tables: list });
  }
}
