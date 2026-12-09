/**
 * THE CLOSEST REAL NAMES TO A NAME THAT DOES NOT EXIST — what a refusal for an
 * unknown view or column carries beside its sentence (`GapRow.nearest`), so a
 * caller that mistyped a name can retry without reading the whole overview
 * again. Pure: the asked text, the known names (each with an optional label),
 * a limit; no session, no engine.
 *
 * THE RULE, the "did you mean" convention of the Rust compiler
 * (`find_best_match_for_name`) and the TypeScript checker
 * (`getSpellingSuggestion`): case is ignored; a candidate text is close when
 * its edit distance from the asked text is at most a third of the asked
 * text's length (and at least 1), or when it starts with the asked text and
 * the asked text is 3 characters or more. The distance counts one inserted,
 * deleted or replaced character, or two neighbours swapped, as one edit
 * (optimal string alignment). The candidate texts of a known name are its
 * name, its label, and each word of either (letters and digits between other
 * characters), so `rating` finds a view labelled "Price × rating". A known
 * name scores its closest text; the closest come first, ties in the order the
 * names were given, at most `limit`. Characters are counted as code points.
 */

/** One name a caller could have used, and the label a person knows it by. */
export interface KnownName {
  readonly name: string;
  readonly label?: string;
}

const WORD = /[^\p{L}\p{N}]+/u;
const PREFIX_FLOOR = 3;

/** The edit distance between two code-point arrays, counting a swap of two neighbours as one edit. */
function distance(a: readonly string[], b: readonly string[]): number {
  const rows: number[][] = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(rows[i - 1]![j]! + 1, row[j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, rows[i - 2]![j - 2]! + 1);
      row.push(best);
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}

/** How close one candidate text is to the asked text, or `undefined` when it is not close by the rule. */
function closeness(asked: readonly string[], askedText: string, text: string, bound: number): number | undefined {
  const t = [...text];
  if (asked.length >= PREFIX_FLOOR && text.startsWith(askedText)) return t.length - asked.length;
  if (Math.abs(t.length - asked.length) > bound) return undefined;
  const d = distance(asked, t);
  return d <= bound ? d : undefined;
}

/** The texts a known name can be found by: its name, its label, and each word of either, lower-cased. */
function textsOf(known: KnownName): string[] {
  const whole = [known.name, ...(known.label !== undefined && known.label.trim().length > 0 ? [known.label] : [])].map((t) => t.toLowerCase());
  return [...new Set([...whole, ...whole.flatMap((t) => t.split(WORD).filter((w) => w.length > 0))])];
}

/** The known names closest to `asked`, closest first, at most `limit`; empty when none is close. */
export function closestNames<K extends KnownName>(asked: string, known: readonly K[], limit = 5): K[] {
  const askedText = asked.toLowerCase();
  const points = [...askedText];
  if (points.length === 0 || limit < 1) return [];
  const bound = Math.max(1, Math.floor(points.length / 3));
  const scored: { readonly known: K; readonly score: number; readonly at: number }[] = [];
  known.forEach((k, at) => {
    let best: number | undefined;
    for (const text of textsOf(k)) {
      const c = closeness(points, askedText, text, bound);
      if (c !== undefined && (best === undefined || c < best)) best = c;
    }
    if (best !== undefined) scored.push({ known: k, score: best, at });
  });
  return scored.sort((x, y) => x.score - y.score || x.at - y.at).slice(0, limit).map((s) => s.known);
}
