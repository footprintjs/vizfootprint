/**
 * TEXT FROM OUTSIDE, ONCE — the one place this folder turns a piece of text it
 * did not write (a value, a column name, a label, a formula, a receipt's names
 * and values, a view id) into words.
 *
 * Every piece passes the caller's {@link Text} strategy exactly once: the
 * chip's (as given, for React to escape), the sentence's (escaped and cut for a
 * reader or a model, `unquoted`), or a host's own (HTML-escaped, say).
 *
 * Text the words said before labels and added columns existed (a value, a
 * column name, a layout order, an id) is said through the strategy alone, so a
 * chip reads it whole, as it always did: a cut that hid the end of an id or of
 * a layout order would be a loss. Text this folder only began to say with them
 * — a view's label, an added column's name and formula, a receipt's names and
 * values — is cut first by the one bound (`../../../prose/quoted.ts` ·
 * `clipped`: the first 60 units, then how long it was), on every door. The cut
 * note is the library's own words and is never escaped.
 *
 * Every piece, once through the strategy, is set apart in an isolate
 * (`../../../name/isolate.ts` · `isolate`, what HTML's `<bdi>` does) when it
 * holds a right-to-left letter or a direction control, so it keeps its own
 * direction and nothing in it turns the words after it round: two Hebrew
 * values in a list keep their order, and a value's own override ends with the
 * value. Text with neither is said byte for byte as before. A cut piece is
 * closed before its cut note, so the note reads in the sentence's direction.
 */
import { clipped, escapedText, quoted } from '../../../prose/quoted.js';
import { isolate } from '../../../name/isolate.js';
import { cutCharacters } from '../../../name/quote.js';
import { MEANING_MAX_CHARACTERS } from '../../../meaning/bounds.js';
import type { Text } from './commitWords.js';

export interface Words {
  /** Outside text the words said before, through the strategy alone. */
  readonly say: Text;
  /** New outside text (an added column's words), cut, then through the strategy. */
  readonly bounded: Text;
  /** A view's label: cut, through the strategy, and quoted — `"Price by region"`. */
  readonly name: Text;
}

/**
 * The app's declared meaning of an act (`./declared.ts`): cut at the meaning
 * table's own bound (`MEANING_MAX_CHARACTERS` characters, counted as the table
 * counts them, in code points), then escaped once and quoted, with how long a
 * cut text was in the same unit (`../../../name/quote.ts` · `quoteCharacters`).
 * A host lookup that hands back a longer text still makes a bounded sentence.
 * Like every other outside text, it is closed in an isolate when it could turn
 * the words round, inside its quotation marks and before its cut note.
 */
export function appWords(text: string): string {
  const { shown, note } = cutCharacters(text, MEANING_MAX_CHARACTERS);
  return `"${isolate(escapedText(shown))}"${note}`;
}

/** `text`, cut by the one bound, through the strategy and closed in its isolate, then its cut note. */
const cutThrough = (strategy: Text, text: string, quote: string): string => {
  const { shown, note } = clipped(text);
  return `${quote}${isolate(strategy(shown))}${quote}${note}`;
};

/** The words of outside text under one strategy: `say` hands the strategy the whole text (the chip's own, which reads a value whole). */
export function wordsFor(strategy: Text): Words {
  return {
    say: (text) => isolate(strategy(text)),
    bounded: (text) => cutThrough(strategy, text, ''),
    name: (text) => cutThrough(strategy, text, '"'),
  };
}

/**
 * One value a sentence names (a path's or a bookmark's name): text by
 * {@link SENTENCE_WORDS}' `name` (quoted, escaped, cut and isolated: for text
 * with no right-to-left letter or direction control, `quoted` byte for byte);
 * anything else by `quoted`'s own words (`none`, `a value that is not a string`).
 */
export const sentenceName = (value: unknown): string => (typeof value === 'string' ? SENTENCE_WORDS.name(value) : quoted(value));

/** A step id or other id a sentence says without quotation marks: text by {@link SENTENCE_WORDS}' `say`; anything else as {@link sentenceName}. */
export const sentenceId = (value: unknown): string => (typeof value === 'string' ? SENTENCE_WORDS.say(value) : quoted(value));

/**
 * The sentence's words (`./actSentence.ts`): every piece escaped and cut by
 * the one bound, as `unquoted` does (`../../../prose/quoted.ts`), the cut
 * piece closed in its isolate before its note. For text with no right-to-left
 * letter and no direction control, `say` is `unquoted` byte for byte.
 */
export const SENTENCE_WORDS: Words = {
  say: (text) => cutThrough(escapedText, text, ''),
  bounded: (text) => cutThrough(escapedText, text, ''),
  name: (text) => cutThrough(escapedText, text, '"'),
};
