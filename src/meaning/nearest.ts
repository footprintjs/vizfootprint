/**
 * The view ids close to one no view has, for a refusal to name. A small local
 * rule: ids are compared with case folded, and an id is close when at most
 * {@link MOST_EDITS} single-character edits (insert, delete, replace) turn one
 * into the other. Ids longer than {@link LONGEST} characters are never
 * compared, so one comparison costs at most `LONGEST × LONGEST` steps.
 */

/** The most edits between two ids that still count as close. */
export const MOST_EDITS = 2;
/** The longest id compared, in characters (code points). */
export const LONGEST = 128;
/** The most ids named. */
export const MOST_NAMED = 5;

/** The edit distance between two lists of characters, or `Infinity` once it is past {@link MOST_EDITS}. */
export function editsBetween(a: readonly string[], b: readonly string[]): number {
  if (Math.abs(a.length - b.length) > MOST_EDITS) return Infinity;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    if (Math.min(...current) > MOST_EDITS) return Infinity;
    previous = current;
  }
  const distance = previous[b.length]!;
  return distance > MOST_EDITS ? Infinity : distance;
}

const characters = (id: string): string[] | undefined => {
  const all = [...id.toLowerCase()];
  return all.length > LONGEST ? undefined : all;
};

/** Up to {@link MOST_NAMED} of `ids` close to `id`: the closest first, ties in the order of `ids`. */
export function nearestIds(id: string, ids: readonly string[]): string[] {
  const wanted = characters(id);
  if (wanted === undefined) return [];
  const close: { readonly id: string; readonly edits: number; readonly at: number }[] = [];
  ids.forEach((candidate, at) => {
    const theirs = characters(candidate);
    const edits = theirs === undefined ? Infinity : editsBetween(wanted, theirs);
    if (edits !== Infinity) close.push({ id: candidate, edits, at });
  });
  return close
    .sort((x, y) => x.edits - y.edits || x.at - y.at)
    .slice(0, MOST_NAMED)
    .map((entry) => entry.id);
}
