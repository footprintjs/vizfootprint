/**
 * Caller text in a sentence, quoted and bounded: a refusal names what it was
 * given, and stays short whatever the caller wrote. `JSON.stringify` does the
 * quoting, so a control character or a quote mark cannot break the sentence,
 * and a lone surrogate is escaped. What it leaves as it is, this file escapes
 * the same way (`\uXXXX`): every format character (Unicode's `Cf`, the bidi
 * controls U+202A–202E and U+2066–2069 among them, which could turn the rest of
 * a sentence around on screen) and the line and paragraph separators U+2028 and
 * U+2029.
 */

/** The longest caller text a sentence quotes, in UTF-16 units. */
export const QUOTE_LIMIT = 40;

/** What `JSON.stringify` leaves raw but a sentence must not show raw. */
const INVISIBLE = /[\p{Cf}\u2028\u2029]/gu;

/** `\uXXXX` for each UTF-16 unit of a character. */
const escape = (char: string): string => {
  let out = '';
  for (let i = 0; i < char.length; i++) out += `\\u${char.charCodeAt(i).toString(16).padStart(4, '0')}`;
  return out;
};

/** `"text"`, or its first `limit` units ({@link QUOTE_LIMIT} unless said) and how long it was. */
export const quote = (text: string, limit: number = QUOTE_LIMIT): string => {
  const shown = JSON.stringify(text.length <= limit ? text : text.slice(0, limit)).replace(INVISIBLE, escape);
  return text.length <= limit ? shown : `${shown}… (${String(text.length)} characters)`;
};
