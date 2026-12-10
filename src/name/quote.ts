/** Caller text quoted for display in a refusal. JSON escapes C0 controls, quotes,
 * backslashes and lone surrogates. Escape other control and format characters
 * and the line and paragraph separators that JSON leaves in the string.
 */
/** The longest caller text a sentence quotes, in UTF-16 units. */
export const QUOTE_LIMIT = 40;

/** What `JSON.stringify` leaves raw but a sentence must not show raw. */
const INVISIBLE = /[\p{Cc}\p{Cf}\u2028\u2029]/gu;

/** `\uXXXX` for each UTF-16 unit of a character. */
const escape = (char: string): string => {
  let out = '';
  for (let i = 0; i < char.length; i++) out += `\\u${char.charCodeAt(i).toString(16).padStart(4, '0')}`;
  return out;
};

/** Quote exactly the supplied text. The caller owns clipping and its explanation. */
export const escapeQuote = (text: string): string => JSON.stringify(text).replace(INVISIBLE, escape);

/** What follows a cut text: how long it was, in the unit the cut counted. */
const cutNote = (length: number): string => `… (${String(length)} characters)`;

/** `"text"`, or its first `limit` units ({@link QUOTE_LIMIT} unless said) and how long it was. */
export const quote = (text: string, limit: number = QUOTE_LIMIT): string => {
  const shown = escapeQuote(text.slice(0, limit));
  return text.length <= limit ? shown : `${shown}${cutNote(text.length)}`;
};

/** UTF-16 units of the code point at `index`: 2 for a whole surrogate pair, else 1. */
const unitsAt = (text: string, index: number): number => (text.codePointAt(index)! > 0xffff ? 2 : 1);

/**
 * `"text"`, or its first `limit` characters (code points, a lone surrogate
 * counted as one) and how long it was in characters, for text whose bound is
 * stated in characters: the cut and its note count the same unit. Linear in
 * the text, with no copy of it.
 */
export const quoteCharacters = (text: string, limit: number): string => {
  const { shown, note } = cutCharacters(text, limit);
  return `${escapeQuote(shown)}${note}`;
};

/**
 * The cut {@link quoteCharacters} makes, apart from the escape: the first
 * `limit` characters to show, and the note that says how long a cut text was
 * (`''` when nothing was cut), for a caller that sets something between the
 * escaped part and the note (an act's sentence closes a right-to-left text there).
 */
export const cutCharacters = (text: string, limit: number): { readonly shown: string; readonly note: string } => {
  let cut = 0;
  for (let shown = 0; cut < text.length && shown < limit; shown++) cut += unitsAt(text, cut);
  if (cut >= text.length) return { shown: text, note: '' };
  let characters = limit;
  for (let at = cut; at < text.length; characters++) at += unitsAt(text, at);
  return { shown: text.slice(0, cut), note: cutNote(characters) };
};
