import { escapeQuote } from '../name/quote.js';

/** Linked-note and agent refusal sentences show this many UTF-16 units per caller string. */
export const QUOTED_CHARACTERS = 60;
const escaped = (text: string): string => escapeQuote(text.slice(0, QUOTED_CHARACTERS));
const cutNote = (text: string): string =>
  (text.length > QUOTED_CHARACTERS ? ` (the first ${QUOTED_CHARACTERS} of ${text.length} characters)` : '');

/**
 * The bound on caller text, apart from how it is escaped: the first
 * {@link QUOTED_CHARACTERS} units to show, and the note that says it was cut
 * (`''` when nothing was). A caller that escapes text its own way (an act's
 * words through a host's strategy) cuts it here first, so every door has one bound.
 */
export function clipped(text: string): { readonly shown: string; readonly note: string } {
  return { shown: text.slice(0, QUOTED_CHARACTERS), note: cutNote(text) };
}

/** One value as a sentence may print it: a string quoted and cut, nothing as `none`, anything else named as not a string. */
export function quoted(value: unknown): string {
  if (value === undefined) return 'none';
  return typeof value === 'string' ? escaped(value) + cutNote(value) : 'a value that is not a string';
}

/**
 * Text escaped as {@link unquoted} escapes it, without quotation marks and
 * NOT cut: for a caller that cuts with {@link clipped} itself and sets
 * something between the escaped part and the note (an act's sentence closes a
 * right-to-left value before the note, `../session/orderedHistory/sentence/text.ts`).
 */
export const escapedText = (text: string): string => escapeQuote(text).slice(1, -1);

/** A name printed without quotation marks, escaped and cut the same way. */
export const unquoted = (text: string): string => escapedText(text.slice(0, QUOTED_CHARACTERS)) + cutNote(text);
