/** Formatting helpers for the bounded names and part lists in agent replies. */
export { QUOTED_CHARACTERS, quoted, unquoted } from '../prose/quoted.js';

export const LISTED_ITEMS = 5;

/** The first {@link LISTED_ITEMS} of a list, and how many more there are. */
export function listed(items: readonly string[], separator = ', '): string {
  const rest = items.length - LISTED_ITEMS;
  return items.slice(0, LISTED_ITEMS).join(separator) + (rest > 0 ? `${separator}and ${rest} more` : '');
}
