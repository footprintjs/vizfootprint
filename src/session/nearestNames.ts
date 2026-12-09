/**
 * THE CLOSEST REAL NAMES TO A NAME THAT DOES NOT EXIST — what a refusal for an
 * unknown view or column carries beside its sentence (`RefusalGap.nearest`), so
 * a caller that mistyped a name can retry without reading the whole overview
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
 *
 * THE BOUNDS. An empty asked name matches nothing. An asked name of one
 * character matches only a NAME (never a label or a word) that is that
 * character or starts with it. An edit distance is worked out only when the
 * asked text and the candidate text are both at most
 * {@link FUZZY_MAX_CHARACTERS} characters; past that, only the prefix rule
 * can match. So one comparison costs at most 128 × 128 steps, and a name
 * costs that once per text it can be found by.
 *
 * `nearest` is part of the ANSWER only (`withNearest`): the gap ledger files the row it always
 * filed, so `gaps()`, a checkpoint and the log never hold it.
 */

import type { GapRow, NearestColumn, NearestView, RefusalGap } from './types.js';

/** One name a caller could have used, and the label a person knows it by. */
export interface KnownName {
  readonly name: string;
  readonly label?: string;
}

/** The longest text, in characters (code points), an edit distance is worked out for; a longer asked or known text can match only by prefix. */
export const FUZZY_MAX_CHARACTERS = 128;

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

/** One comparison of a lower-cased asked text with one lower-cased candidate text: its score when close, and the edit-distance steps it took (0 when the rule decided without one). */
export interface Closeness {
  readonly score?: number;
  readonly steps: number;
}

/** How close one candidate text is to the asked text (both lower-cased; the asked text 2 characters or more), by the rule and within the bounds above. */
export function closenessOf(asked: string, text: string): Closeness {
  const a = [...asked];
  const t = [...text];
  if (a.length >= PREFIX_FLOOR && text.startsWith(asked)) return { score: t.length - a.length, steps: 0 };
  if (a.length > FUZZY_MAX_CHARACTERS || t.length > FUZZY_MAX_CHARACTERS) return { steps: 0 };
  const bound = Math.max(1, Math.floor(a.length / 3));
  if (Math.abs(t.length - a.length) > bound) return { steps: 0 };
  const d = distance(a, t);
  return d <= bound ? { score: d, steps: a.length * t.length } : { steps: a.length * t.length };
}

/** The texts a known name can be found by: its name, its label, and each word of either, lower-cased. */
function textsOf(known: KnownName): string[] {
  const whole = [known.name, ...(known.label !== undefined && known.label.trim().length > 0 ? [known.label] : [])].map((t) => t.toLowerCase());
  return [...new Set([...whole, ...whole.flatMap((t) => t.split(WORD).filter((w) => w.length > 0))])];
}

/** A one-character asked name: the names that are it or start with it, the shorter first. */
function oneCharacter(asked: string, name: string): number | undefined {
  const lower = name.toLowerCase();
  return lower.startsWith(asked) ? [...lower].length - 1 : undefined;
}

/** The known names closest to `asked`, closest first, at most `limit`; empty when none is close. */
export function closestNames<K extends KnownName>(asked: string, known: readonly K[], limit = 5): K[] {
  const askedText = asked.toLowerCase();
  const length = [...askedText].length;
  if (length === 0 || limit < 1) return [];
  const scored: { readonly known: K; readonly score: number; readonly at: number }[] = [];
  known.forEach((k, at) => {
    let best: number | undefined;
    if (length === 1) best = oneCharacter(askedText, k.name);
    else {
      for (const text of textsOf(k)) {
        const { score } = closenessOf(askedText, text);
        if (score !== undefined && (best === undefined || score < best)) best = score;
      }
    }
    if (best !== undefined) scored.push({ known: k, score: best, at });
  });
  return scored.sort((x, y) => x.score - y.score || x.at - y.at).slice(0, limit).map((s) => s.known);
}

/**
 * The refusal as the caller is answered: the filed row itself when nothing is close (so the
 * answer is the row `gaps()` holds, byte for byte), else a frozen copy of it with `nearest`.
 * The ledger's row is never changed.
 */
export function withNearest(row: GapRow, nearest: readonly NearestView[] | readonly NearestColumn[]): RefusalGap {
  if (nearest.length === 0) return row;
  return Object.freeze({ ...row, nearest: Object.freeze(nearest.map((n) => Object.freeze({ ...n }))) as RefusalGap['nearest'] });
}
