/**
 * WHAT A CITED PHRASE LIGHTS, AND WHAT IT SAYS — the one rule, both ways.
 *
 * Text → charts: a phrase citing a SAVED SELECTION lights the rows that
 * selection holds, ON ITS TABLE (`SavedRowsResult.table`/`rowIds`), and on each
 * other table a relation the session holds carries them to (`related`) — never
 * by a bare id on a table it does not name. A phrase citing a commit or a
 * bookmark lights nothing: a commit is a moment and a bookmark names one, and
 * neither is a set of rows, so the phrase stays what it already is, a
 * click-to-seek link. A dropped ref (a selection the session no longer holds)
 * lights nothing, as before.
 *
 * Charts → text: a phrase is marked when the dashboard's hover holds any of its
 * rows on the hover's table, by the hover owner's own rule (`markHover`: rows
 * counted once per row, string ids, SameValueZero) — "all" only when every one
 * of its rows there is pointed at.
 *
 * The words never claim more than the views draw. What is lit is said PER VIEW,
 * from each view's own window (`SavedRowsResult.views`): crossfilter leaves a
 * view's own clause off, so the view a selection was made on still draws rows
 * a global count would call "filtered out". A read the session refused is said
 * with its sentence, lighting nothing.
 */
import type { SavedRowsResult } from 'vizfootprint/session';
import { hoverAttrs, type MarkHover, type TableHover } from '../charts/hover/index.js';
import { dataReasonOf } from '../adapter/notJudged.js';
import { REASON_WORDS } from '../panels/reasonWords.js';

/** What one phrase does under the pointer. */
export type PhraseRows =
  /** A commit or bookmark phrase: a click seeks; pointing lights nothing. */
  | { readonly kind: 'seek' }
  /** A saved-selection phrase whose rows have not been read yet: lights nothing until they are. */
  | { readonly kind: 'reading' }
  /** A saved-selection phrase whose rows could not be read: lights nothing, and says why. */
  | { readonly kind: 'refused'; readonly said: string }
  /** A saved-selection phrase: pointing sets the hover to `rows` (on its table, and where a relation carries them); `said` is what the views draw of them, when not all of it. */
  | { readonly kind: 'rows'; readonly rows: TableHover; readonly said?: string };

/** The rows a phrase stands for, from its saved-selection id and the session's answer for it (`undefined` = not read yet). */
export function phraseRows(savedId: string | undefined, answer: SavedRowsResult | undefined): PhraseRows {
  if (savedId === undefined) return { kind: 'seek' };
  if (answer === undefined) return { kind: 'reading' };
  if (!answer.ok) return { kind: 'refused', said: `pointing lights nothing: ${answer.rejected}` };
  const related = answer.related.map((r) => ({ table: r.table, ids: r.rowIds }));
  const rows: TableHover = { table: answer.table, ids: answer.rowIds, ...(related.length > 0 ? { related } : {}) };
  const said = drawnWords(answer);
  return { kind: 'rows', rows, ...(said === undefined ? {} : { said }) };
}

/**
 * What the views draw of a saved selection's rows, in words — or `undefined`
 * when every view draws every row it holds. Never fewer rows lit silently:
 * `lit on 2 of 3 views; on "loans by month" 3 of 5 rows are filtered out` —
 * views that say the same thing are named together.
 */
export function drawnWords(answer: Extract<SavedRowsResult, { ok: true }>): string | undefined {
  const unjudged = (answer.notJudged ?? []).map((n) => `read over today's rows of "${n.table}": ${REASON_WORDS[dataReasonOf(n.reason)]}`);
  if (answer.rowIds.length === 0) return ['it holds no rows', ...unjudged].join('; ');
  const drawing = answer.views.flatMap((v) => (v.reach === 'rows' ? [v] : []));
  const lit = drawing.filter((v) => v.drawn > 0).length;
  const partial = drawing.filter((v) => v.drawn < v.held);
  const all = answer.views.length;
  if (lit === all && partial.length === 0 && unjudged.length === 0) return undefined;
  // views that say the same thing say it once: `on "scatter", "line" and "bars" all 3 rows are filtered out`
  const said = new Map<string, string[]>();
  for (const v of partial) {
    const words = filteredWords(v.held, v.drawn);
    said.set(words, [...(said.get(words) ?? []), `"${v.label ?? v.viewId}"`]);
  }
  const filtered = [...said].map(([words, names]) => `on ${listed(names)} ${words}`);
  return [`lit on ${String(lit)} of ${String(all)} view${all === 1 ? '' : 's'}`, ...filtered, ...unjudged].join('; ');
}

/** Names in a sentence: `"a"`, `"a" and "b"`, `"a", "b" and "c"`. */
function listed(names: readonly string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
}

/** The rows of a selection one view's window removes, in words: `held` on its table, `drawn` kept. */
export function filteredWords(held: number, drawn: number): string {
  if (held === 1) return 'its one row is filtered out';
  if (drawn === 0) return `all ${String(held)} rows are filtered out`;
  return `${String(held - drawn)} of ${String(held)} rows are filtered out`;
}

/** How many of a phrase's rows the dashboard's hover reaches, in words — or `undefined` when none are. "all" by the hover owner's rule. */
export function pointedWords(h: MarkHover): string | undefined {
  const look = hoverAttrs(h)['data-hovered'];
  if (look === undefined) return undefined;
  if (h.rows === 1) return 'its one row is pointed at';
  if (look === 'all') return `all ${String(h.rows)} rows of this phrase are pointed at`;
  return `${String(h.hovered)} of ${String(h.rows)} rows of this phrase are pointed at`;
}
