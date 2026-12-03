/**
 * UNTRUSTED TEXT IN A SENTENCE — a name, a reason or a position that came in
 * on a reply is never printed whole or raw.
 *
 * A refusal's sentence is read by a model and logged by a host, and what it
 * quotes was written by whoever made the reply. So every such string is
 * written through `JSON.stringify` (a newline or an escape sequence is printed
 * as an escape, never as itself) and is cut to {@link QUOTED_CHARACTERS}; a
 * list names at most {@link LISTED_ITEMS} and counts the rest.
 */
export const QUOTED_CHARACTERS = 60;
export const LISTED_ITEMS = 5;

const escaped = (text: string): string => JSON.stringify(text.slice(0, QUOTED_CHARACTERS));
const cutNote = (text: string): string =>
  (text.length > QUOTED_CHARACTERS ? ` (the first ${QUOTED_CHARACTERS} of ${text.length} characters)` : '');

/** One value as a sentence may print it: a string quoted and cut, nothing as `none`, anything else named as not a string. */
export function quoted(value: unknown): string {
  if (value === undefined) return 'none';
  return typeof value === 'string' ? escaped(value) + cutNote(value) : 'a value that is not a string';
}

/** A name printed without quotation marks, escaped and cut the same way. */
export const unquoted = (text: string): string => escaped(text).slice(1, -1) + cutNote(text);

/** The first {@link LISTED_ITEMS} of a list, and how many more there are. */
export function listed(items: readonly string[], separator = ', '): string {
  const rest = items.length - LISTED_ITEMS;
  return items.slice(0, LISTED_ITEMS).join(separator) + (rest > 0 ? `${separator}and ${rest} more` : '');
}
