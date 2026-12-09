/**
 * ONE SCALAR IN PLAIN WORDS — the blank value as `∅`, a fractional number to
 * two decimals, text through the caller's {@link Text} strategy (the empty text
 * as `""`, so a value never reads as nothing). Shared by a commit's value
 * (`./commitWords.ts`) and an added column's receipt (`./addedColumn.ts`).
 */
import type { Text } from './commitWords.js';

export const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Text that came from outside, through the strategy; the empty text as `""`, so a value never reads as nothing. */
export const textWords = (v: string, text: Text): string => (v === '' ? '""' : text(v));

/** One scalar in plain words: `∅` for the blank value, 2dp for a fractional number, the value itself otherwise; `undefined` for anything that is not a scalar. */
export function scalarWords(v: unknown, text: Text): string | undefined {
  if (v === null) return '∅';
  if (typeof v === 'number') return Number.isFinite(v) ? String(Number.isInteger(v) ? v : round2(v)) : undefined;
  if (typeof v === 'string') return textWords(v, text);
  if (typeof v === 'boolean') return String(v);
  return undefined;
}
