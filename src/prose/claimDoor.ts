/**
 * The door rules for a ref's CLAIM (./claim.ts), called by the one prose
 * validator (./validate.ts) for every ref that carries one. Each rule refuses
 * in its own sentence, and no sentence prints text the caller sent.
 */
import { CLAIM_MEASURES, spanDigitsAgree } from './claim.js';
import { PROSE_SENTENCES } from './sentences.js';

/** What the claim rules need from the validator: the ref, its span's text, the tables, and the sentence sink. */
export interface ClaimAtDoor {
  readonly claim: unknown;
  /** The ref cites a saved selection: no position to count at. */
  readonly citesSaved: boolean;
  /** The words the span covers, when the span is inside the text; absent = the span was refused already. */
  readonly spanText: string | undefined;
  /** The tables a claim may name (the cursor's); absent = not judged (the def door before data). */
  readonly tables: readonly string[] | undefined;
  readonly refuse: (rule: string, template: string, extra?: Record<string, string>) => void;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Judge one claim: shape, measure, value, table, the saved-selection rule and the digit rule. */
export function judgeClaim({ claim, citesSaved, spanText, tables, refuse }: ClaimAtDoor): void {
  if (citesSaved) refuse('claim-saved', PROSE_SENTENCES.claimSaved);
  if (!isObject(claim)) {
    refuse('claim', PROSE_SENTENCES.claim);
    return;
  }
  if (!(CLAIM_MEASURES as readonly unknown[]).includes(claim.measure)) refuse('claim-measure', PROSE_SENTENCES.claimMeasure, { measures: CLAIM_MEASURES.join(', ') });
  const value = claim.value;
  const wholeValue = typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
  if (!wholeValue) refuse('claim-value', PROSE_SENTENCES.claimValue);
  else if (spanText !== undefined && !spanDigitsAgree(spanText, value)) refuse('claim-digits', PROSE_SENTENCES.claimDigits, { value: String(value) });
  if (claim.table !== undefined && typeof claim.table !== 'string') refuse('claim-table', PROSE_SENTENCES.claimTableName);
  else if (tables !== undefined) {
    const list = tables.join(', ');
    if (typeof claim.table === 'string' && !tables.includes(claim.table)) refuse('claim-table', PROSE_SENTENCES.claimTable, { tables: list });
    else if (claim.table === undefined && tables.length > 1) refuse('claim-table', PROSE_SENTENCES.claimTableNeeded, { count: String(tables.length), tables: list });
  }
}
