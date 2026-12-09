/**
 * The view ids close to one no view has, for a refusal to name. A small local
 * rule, bounded by construction:
 *
 * - ids are compared with case folded, and an id is close when at most
 *   {@link MOST_EDITS} single-character edits (insert, delete, replace) turn
 *   one into the other, and fewer edits than the asked id has characters (so
 *   an empty or one-character id is never "close" to an unrelated one);
 * - an id longer than {@link LONGEST} characters takes no part;
 * - the candidates are prepared once per call ({@link candidatesOf}), and one
 *   comparison walks only the band of cells within `MOST_EDITS` of the
 *   diagonal: at most `1 + LONGEST × (2 × MOST_EDITS + 1)` steps.
 *
 * The caller bounds how many ids it asks about (`readMeanings` asks for the
 * first {@link HINTED_ROWS} unknown rows only).
 */

/** The most edits between two ids that still count as close. */
export const MOST_EDITS = 2;
/** The longest id compared, in characters (code points) after case folding. */
export const LONGEST = 128;
/** The most ids named. */
export const MOST_NAMED = 5;
/** How many unknown-view rows of one table get a hint; later ones get the plain sentence. */
export const HINTED_ROWS = 5;
/** The most steps one comparison takes. */
export const MOST_STEPS_PER_COMPARISON = 1 + LONGEST * (2 * MOST_EDITS + 1);

/** A counter a test hands in to count the work done; each comparison and each cell it fills is one step. */
export interface Steps {
  count: number;
}

/** A view id ready to compare: its characters with case folded, and its place in the views. */
export interface Candidate {
  readonly id: string;
  readonly folded: readonly string[];
  readonly at: number;
}

/** An id's characters with case folded, or `undefined` when it is longer than {@link LONGEST}. */
export function foldedOf(id: string): string[] | undefined {
  // Each character is one or two code units and folding never shortens text: past this, it is too long.
  if (id.length > 2 * LONGEST) return undefined;
  const folded = [...id.toLowerCase()];
  return folded.length > LONGEST ? undefined : folded;
}

/** The ids that take part in closeness, prepared once. */
export function candidatesOf(ids: readonly string[]): Candidate[] {
  const candidates: Candidate[] = [];
  ids.forEach((id, at) => {
    const folded = foldedOf(id);
    if (folded !== undefined) candidates.push({ id, folded, at });
  });
  return candidates;
}

/**
 * The edit distance between two lists of characters, or `Infinity` once it is
 * past `most`. Only the cells within `most` of the diagonal are filled, and
 * the walk stops at the first row whose every cell is past `most`.
 */
export function editsBetween(a: readonly string[], b: readonly string[], most: number, steps?: Steps): number {
  if (steps !== undefined) steps.count++;
  if (Math.abs(a.length - b.length) > most) return Infinity;
  let previous = new Array<number>(b.length + 1);
  let current = new Array<number>(b.length + 1);
  const first = Math.min(most, b.length);
  for (let j = 0; j <= first; j++) previous[j] = j;
  previous[first + 1] = Infinity;
  for (let i = 1; i <= a.length; i++) {
    const from = Math.max(1, i - most);
    const to = Math.min(b.length, i + most);
    // The cell left of the band: the first column inside it, else past every bound.
    current[from - 1] = from === 1 ? i : Infinity;
    let best = current[from - 1]!;
    for (let j = from; j <= to; j++) {
      if (steps !== undefined) steps.count++;
      const cell = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      current[j] = cell;
      best = Math.min(best, cell);
    }
    // The cell right of the band, which the next row reads.
    current[to + 1] = Infinity;
    if (best > most) return Infinity;
    [previous, current] = [current, previous];
  }
  const distance = previous[b.length]!;
  return distance > most ? Infinity : distance;
}

/** Up to {@link MOST_NAMED} of the candidates close to `id`: the closest first, ties in view order. */
export function nearestIds(id: string, candidates: readonly Candidate[], steps?: Steps): string[] {
  const wanted = foldedOf(id);
  if (wanted === undefined || wanted.length === 0) return [];
  const most = Math.min(MOST_EDITS, wanted.length - 1);
  const close: { readonly id: string; readonly edits: number; readonly at: number }[] = [];
  for (const candidate of candidates) {
    const edits = editsBetween(wanted, candidate.folded, most, steps);
    if (edits !== Infinity) close.push({ id: candidate.id, edits, at: candidate.at });
  }
  return close
    .sort((x, y) => x.edits - y.edits || x.at - y.at)
    .slice(0, MOST_NAMED)
    .map((entry) => entry.id);
}
