export const QUOTED_CHARACTERS = 60;

/** Control (Cc), format (Cf), line separator (Zl) and paragraph separator (Zp) characters that `JSON.stringify` leaves as they are. */
const UNPRINTED = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu;
const unitEscapes = (character: string): string =>
  Array.from({ length: character.length }, (_, at) => `\\u${character.charCodeAt(at).toString(16).padStart(4, '0')}`).join('');
const escaped = (text: string): string => JSON.stringify(text.slice(0, QUOTED_CHARACTERS)).replace(UNPRINTED, unitEscapes);
const cutNote = (text: string): string =>
  (text.length > QUOTED_CHARACTERS ? ` (the first ${QUOTED_CHARACTERS} of ${text.length} characters)` : '');

/** One value as a sentence may print it: a string quoted and cut, nothing as `none`, anything else named as not a string. */
export function quoted(value: unknown): string {
  if (value === undefined) return 'none';
  return typeof value === 'string' ? escaped(value) + cutNote(value) : 'a value that is not a string';
}

/** A name printed without quotation marks, escaped and cut the same way. */
export const unquoted = (text: string): string => escaped(text).slice(1, -1) + cutNote(text);
