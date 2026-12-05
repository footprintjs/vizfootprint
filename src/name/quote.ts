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

/** `"text"`, or its first `limit` units ({@link QUOTE_LIMIT} unless said) and how long it was. */
export const quote = (text: string, limit: number = QUOTE_LIMIT): string => {
  const shown = escapeQuote(text.slice(0, limit));
  return text.length <= limit ? shown : `${shown}… (${String(text.length)} characters)`;
};
