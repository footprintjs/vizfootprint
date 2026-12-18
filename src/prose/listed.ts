/**
 * A LIST IN A SENTENCE — the shared rule for shortening it: the first
 * {@link LISTED_ITEMS} items, then how many more there are ("a, b, c, d, e,
 * and 35 more"). The count is exact and the items keep their order, so a cut
 * list never says more or less than the list held.
 *
 * Agent replies (`../agent/quoted.ts`) and the sentence of an act
 * (`../session/orderedHistory/sentence/`) both write lists through it.
 */

/** How many items a list in a sentence names before it says how many more there are, unless the caller says otherwise. */
export const LISTED_ITEMS = 5;

/** A count of items to name: a whole number of at least 1, or `Infinity` for every item; anything else is {@link LISTED_ITEMS}. */
const countOf = (shown: unknown): number =>
  (typeof shown === 'number' && (shown === Infinity || (Number.isInteger(shown) && shown >= 1)) ? shown : LISTED_ITEMS);

/**
 * The first `shown` items joined by `separator`, then `and N more` when there
 * are more. `shown` is a whole number of at least 1, or `Infinity` for every
 * item; any other value (0, a negative, a fraction, `NaN`, not a number) names
 * {@link LISTED_ITEMS}.
 */
export function listed(items: readonly string[], separator = ', ', shown: unknown = LISTED_ITEMS): string {
  const count = countOf(shown);
  const rest = items.length - count;
  return items.slice(0, count).join(separator) + (rest > 0 ? `${separator}and ${String(rest)} more` : '');
}
