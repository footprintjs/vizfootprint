/**
 * WHAT A CITED PHRASE LIGHTS, AND WHAT IT SAYS — the one rule, both ways.
 *
 * Text → charts: a phrase citing a SAVED SELECTION lights the rows that
 * selection holds (`SavedRowsResult.rowIds`, the session's read). A phrase
 * citing a commit or a bookmark lights nothing: a commit is a moment and a
 * bookmark names one, and neither is a set of rows, so the phrase stays what it
 * already is, a click-to-seek link. A dropped ref (a selection the session no
 * longer holds) lights nothing, as before.
 *
 * Charts → text: a phrase is marked when the dashboard's hover holds any of its
 * rows, by the hover owner's own rule (`markHover`: rows counted once per row,
 * string ids, SameValueZero) — "all" only when every row is pointed at.
 *
 * The words never claim more than the record holds: rows the live selections
 * remove are SAID ("2 of 5 rows are filtered out here"), and a read the session
 * refused is said with its sentence, lighting nothing.
 */
import type { SavedRowsResult } from 'vizfootprint/session';
import { hoverAttrs, type MarkHover } from '../charts/hover/index.js';

/** What one phrase does under the pointer. */
export type PhraseRows =
  /** A commit or bookmark phrase: a click seeks; pointing lights nothing. */
  | { readonly kind: 'seek' }
  /** A saved-selection phrase whose rows have not been read yet: lights nothing until they are. */
  | { readonly kind: 'reading' }
  /** A saved-selection phrase whose rows could not be read: lights nothing, and says why. */
  | { readonly kind: 'refused'; readonly said: string }
  /** A saved-selection phrase: lights these rows (one entry per row); `said` names the rows filtered out here, if any. */
  | { readonly kind: 'rows'; readonly rowIds: readonly string[]; readonly said?: string };

/** The rows a phrase stands for, from its saved-selection id and the session's answer for it (`undefined` = not read yet). */
export function phraseRows(savedId: string | undefined, answer: SavedRowsResult | undefined): PhraseRows {
  if (savedId === undefined) return { kind: 'seek' };
  if (answer === undefined) return { kind: 'reading' };
  if (!answer.ok) return { kind: 'refused', said: `pointing lights nothing: ${answer.rejected}` };
  const said = filteredWords(answer.rowIds.length, answer.shown);
  return { kind: 'rows', rowIds: answer.rowIds, ...(said === undefined ? {} : { said }) };
}

/** The rows the live selections remove, in words — or `undefined` when none are removed. Never fewer rows lit silently. */
export function filteredWords(held: number, shown: number): string | undefined {
  if (held === 0) return 'it holds no rows here';
  const out = held - shown;
  if (out <= 0) return undefined;
  if (held === 1) return 'its one row is filtered out here';
  return `${String(out)} of ${String(held)} rows are filtered out here`;
}

/** How many of a phrase's rows the dashboard's hover reaches, in words — or `undefined` when none are. "all" by the hover owner's rule. */
export function pointedWords(h: MarkHover): string | undefined {
  const look = hoverAttrs(h)['data-hovered'];
  if (look === undefined) return undefined;
  if (h.rows === 1) return 'its one row is pointed at';
  if (look === 'all') return `all ${String(h.rows)} rows of this phrase are pointed at`;
  return `${String(h.hovered)} of ${String(h.rows)} rows of this phrase are pointed at`;
}
