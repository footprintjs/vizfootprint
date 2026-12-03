/**
 * "CHECK THIS NUMBER" — the claim a person's link carries, read from its words
 * by the door's own digit rule (`./claim.ts` · `digitRuns`, `spanDigitsAgree`),
 * never by a second reading of numbers.
 */
import { digitRuns, isWholeValue, spanDigitsAgree } from './claim.js';
import type { ProseClaim } from './claim.js';

/** Why a link's words give no one number to check: no digit, more than one number, or a number past 2^53 − 1. */
export const NO_NUMBER_REASONS = ['no-digits', 'several', 'too-large'] as const;
export type NoNumberReason = (typeof NO_NUMBER_REASONS)[number];

/** The one number a link's words state, or why there is none. */
export type WordsNumber = { readonly value: number } | { readonly reason: NoNumberReason };

/**
 * The one number the words state, under the digit rule: every run of digits
 * (grouping as the door groups) must read as the same number. Words with two
 * different numbers ("3 of 4") give none, because the door would accept a
 * claim of either and the person did not say which.
 */
export function wordsNumber(words: string): WordsNumber {
  const values = new Set(digitRuns(words));
  if (values.size === 0) return { reason: 'no-digits' };
  if (values.size > 1) return { reason: 'several' };
  const value = Number([...values][0]!);
  return isWholeValue(value) && BigInt(value) === [...values][0] ? { value } : { reason: 'too-large' };
}

/** A link as the person has it now: its words and the commit it cites. */
export interface LinkNow {
  readonly words: string;
  readonly commit: string;
}

/** The link as the stored record had it, with the claim it carried. */
export interface LinkBefore extends LinkNow {
  readonly claim: ProseClaim;
}

/**
 * The claim a link whose check is ON carries after an edit, or undefined when
 * its words give no number to claim. The stored claim is kept while it cites
 * the same commit and its words still show its value (the words unchanged,
 * or changed and still holding it as digits); otherwise the value follows the
 * words, because it is the person's number; and when the words give no one
 * number, there is no claim. A value the words no longer show is never kept.
 */
export function claimAfterEdit(now: LinkNow, before?: LinkBefore): ProseClaim | undefined {
  const number = wordsNumber(now.words);
  const showsDigits = !('reason' in number) || number.reason !== 'no-digits';
  if (before !== undefined && before.commit === now.commit && (now.words === before.words || showsDigits) && spanDigitsAgree(now.words, before.claim.value)) return before.claim;
  if ('reason' in number) return undefined;
  return { ...before?.claim, measure: 'rows', value: number.value };
}
