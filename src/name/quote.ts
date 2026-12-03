/**
 * Caller text in a sentence, quoted and bounded: a refusal names what it was
 * given, and stays short whatever the caller wrote. `JSON.stringify` does the
 * quoting, so a control character or a quote mark cannot break the sentence.
 */

/** The longest caller text a sentence quotes, in UTF-16 units. */
export const QUOTE_LIMIT = 40;

/** `"text"`, or its first {@link QUOTE_LIMIT} units and how long it was. */
export const quote = (text: string): string =>
  text.length <= QUOTE_LIMIT ? JSON.stringify(text) : `${JSON.stringify(text.slice(0, QUOTE_LIMIT))}… (${String(text.length)} characters)`;
