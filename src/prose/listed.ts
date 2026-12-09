/**
 * A LIST IN A SENTENCE — the one rule for shortening it: the first
 * {@link LISTED_ITEMS} items, then how many more there are ("a, b, c, d, e,
 * and 35 more"). The count is exact and the items keep their order, so a cut
 * list never says more or less than the list held.
 *
 * Agent replies (`../agent/quoted.ts`) and the sentence of an act
 * (`../session/orderedHistory/sentence/`) both write lists through it.
 */

/** How many items a list in a sentence names before it says how many more there are, unless the caller says otherwise. */
export const LISTED_ITEMS = 5;

/**
 * The first `shown` items joined by `separator`, then `and N more` when there
 * are more. `shown` is a whole number of at least 1, or `Infinity` for every
 * item; the caller judges it.
 */
export function listed(items: readonly string[], separator = ', ', shown: number = LISTED_ITEMS): string {
  const rest = items.length - shown;
  return items.slice(0, shown).join(separator) + (rest > 0 ? `${separator}and ${String(rest)} more` : '');
}
