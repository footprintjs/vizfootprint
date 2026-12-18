/**
 * WHAT A CITED PHRASE LIGHTS, AND WHAT IT SAYS — the shared rule, both ways.
 *
 * Text → charts: a phrase citing a SAVED SELECTION lights the rows that
 * selection holds, ON ITS TABLE (`SavedRowsResult.table`/`rowIds`), and on each
 * other table a relation the session holds carries them to (`related`) — never
 * by a bare id on a table it does not name. A phrase citing a COMMIT or a
 * BOOKMARK lights the rows its MOMENT selects: every moment has a selection in
 * force (the selections the fold holds at that commit; a bookmark names one),
 * and those conditions pick rows exactly as a saved selection's do, by the same
 * read (`MomentRowsResult`, `session.rowsAt`). Its press stays a seek. A moment
 * with no selection in force picks no rows: it lights nothing and says so,
 * never every row. A dropped ref (a target the session no longer holds) lights
 * nothing, as before.
 *
 * Charts → text: a phrase is marked when the dashboard's hover holds any of its
 * rows on the hover's table, by the hover owner's own rule (`markHover`: rows
 * counted once per row, string ids, SameValueZero) — "all" only when every one
 * of its rows there is pointed at.
 *
 * The words never claim more than the views draw. What is lit is said PER VIEW,
 * from each view's own window (`SavedRowsResult.views`): crossfilter leaves a
 * view's own clause off, so the view a selection was made on still draws rows
 * a global count would call "filtered out". A view left dark says why — no
 * relation, more than one, a table not here, no row joined. A row carried onto
 * an aggregate's group the selection holds only some of is "only partly in
 * it", drawn `some` (`TableHover.related[].partly`). A read the session refused
 * is said with its sentence, lighting nothing.
 */
import type { SavedRowsResult } from 'vizfootprint/session';
import type { CitedTarget } from './citedLinkProps.js';
import type { MomentRows } from './momentRows.js';
import { hoverAttrs, hoverPort, markHover, rowsOn, type HoverState, type MarkHover, type TableHover } from '../charts/hover/index.js';
import { dataReasonOf } from '../adapter/notJudged.js';
import { REASON_WORDS } from '../panels/reasonWords.js';
import { numberText } from '../primitives/amount.js';

/** What one phrase does under the pointer. */
export type PhraseRows =
  /** A phrase that cites nothing to read (no saved selection, and a step on a page that reads no moments): a click seeks; pointing lights nothing. */
  | { readonly kind: 'seek' }
  /** A phrase whose rows have not been read yet: lights nothing until they are. */
  | { readonly kind: 'reading' }
  /** A phrase whose rows could not be read: lights nothing, and says why. */
  | { readonly kind: 'refused'; readonly said: string }
  /** A phrase with rows: pointing sets the hover to `rows` (on its table, and where a relation carries them); `said` is what the views draw of them, when not all of it. */
  | { readonly kind: 'rows'; readonly rows: TableHover; readonly said?: string };

/** The rows a read answered with, whoever asked: a saved selection or a moment. */
type RowsAnswered = Pick<Extract<SavedRowsResult, { ok: true }>, 'table' | 'rowIds' | 'related' | 'views' | 'notJudged'>;

/**
 * The rows a phrase stands for, from what it cites — a saved selection's id, or
 * the ref itself (`{ saved }`, `{ commit }`, `{ bookmark }`) — and the session's
 * answer for it (`undefined` = not read yet). A ref that cites nothing to read
 * is `seek`.
 */
export function phraseRows(cites: string | CitedTarget | undefined, answer: SavedRowsResult | MomentRows | undefined): PhraseRows {
  const ref = typeof cites === 'string' ? { saved: cites } : cites;
  if (ref === undefined || (ref.saved === undefined && ref.commit === undefined && ref.bookmark === undefined)) return { kind: 'seek' };
  if (answer === undefined) return { kind: 'reading' };
  if (!answer.ok) return { kind: 'refused', said: `pointing lights nothing: ${answer.rejected}` };
  const related = answer.related.map((r) => ({ table: r.table, ids: r.rowIds, ...(r.partly === undefined ? {} : { partly: r.partly }) }));
  const rows: TableHover = { table: answer.table, ids: answer.rowIds, ...(related.length > 0 ? { related } : {}) };
  const said = drawnWords(answer);
  return { kind: 'rows', rows, ...(said === undefined ? {} : { said }) };
}

/**
 * How much of a phrase the dashboard's hover reaches: its rows read ON THE
 * HOVER'S TABLE (its own, or the rows a relation carried there), by the hover
 * owner's rule (`markHover`). The shared rule both a drawn phrase's look
 * (`useLinkedPhrases`) and a host's question (`litRefs`) answer with.
 */
export function phraseMark(rows: TableHover, hover: HoverState): MarkHover {
  return markHover(hoverPort(hover?.ids ?? null, undefined, hover?.partly), rowsOn(rows, hover?.table)?.ids ?? []);
}

/**
 * What the views draw of a saved selection's or a moment's rows, in words — or `undefined`
 * when every view draws every row it holds, wholly. Never fewer rows lit
 * silently, and never a view left dark without its reason:
 * `lit on 2 of 3 views; on "loans by month" 3 of 5 rows are filtered out;
 * not lit on "loans": no relation to "books"` — views that say the same thing
 * are named together. A row that stands for more rows than the selection holds
 * (an aggregate's group it holds some of) is counted by the hover owner's own
 * partial rule: `on "by shelf" 1 of 2 rows are only partly in it`.
 */
export function drawnWords(answer: RowsAnswered): string | undefined {
  const unjudged = (answer.notJudged ?? []).map((n) => `read over today's rows of "${n.table}": ${REASON_WORDS[dataReasonOf(n.reason)]}`);
  if (answer.rowIds.length === 0) return ['it holds no rows', ...unjudged].join('; ');
  const lit = answer.views.filter((v) => v.reach === 'rows' && v.drawn > 0).length;
  const all = answer.views.length;
  // views that say the same thing say it once: `on "scatter", "line" and "bars" all 3 rows are filtered out`
  const said = new Map<string, string[]>();
  for (const v of answer.views) {
    const words = viewWords(v, answer.table);
    if (words !== undefined) said.set(words, [...(said.get(words) ?? []), `"${v.label ?? v.viewId}"`]);
  }
  if (lit === all && said.size === 0 && unjudged.length === 0) return undefined;
  const views = [...said].map(([words, names]) => (words.startsWith(DARK) ? `not lit on ${listed(names)}: ${words.slice(DARK.length)}` : `on ${listed(names)} ${words}`));
  return [`lit on ${String(lit)} of ${String(all)} view${all === 1 ? '' : 's'}`, ...views, ...unjudged].join('; ');
}

/** Marks a view's words as the reason it is dark (`not lit on "x": …`), so dark views group apart from lit ones. */
const DARK = '\u0000';

/** Why a view that draws no row of the selection is dark: `table` is the selection's, `own` the view's. */
const DARK_WORDS = {
  unrelated: (table: string) => `no relation to "${table}"`,
  ambiguous: (table: string) => `more than one relation to "${table}", so its rows are ambiguous`,
  'not-here': (_table: string, own: string) => `its table "${own}" is not a table at this moment`,
} as const;

/** What one view says of the selection — its filtered and partial rows, or why it is dark — or `undefined` when it draws them all, wholly. */
function viewWords(v: RowsAnswered['views'][number], table: string): string | undefined {
  if (v.reach !== 'rows') return DARK + DARK_WORDS[v.reach](table, v.table);
  if (v.held === 0) return `${DARK}no row of "${v.table}" is joined to them`;
  const words = [v.drawn < v.held ? filteredWords(v.held, v.drawn) : undefined, v.partly === undefined ? undefined : partlyWords(v.partly, v.drawn)];
  const told = words.filter((w) => w !== undefined);
  return told.length === 0 ? undefined : told.join(', and ');
}

/** The drawn rows of one view that stand for more rows than the selection holds, in words: `partly` of the `drawn`. */
export function partlyWords(partly: number, drawn: number): string {
  if (drawn === 1) return 'its one row is only partly in it';
  if (partly === drawn) return `all ${numberText(drawn)} rows are only partly in it`;
  return `${numberText(partly)} of ${numberText(drawn)} rows ${partly === 1 ? 'is' : 'are'} only partly in it`;
}

/** Names in a sentence: `"a"`, `"a" and "b"`, `"a", "b" and "c"`. */
function listed(names: readonly string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]!}`;
}

/** The rows of a selection one view's window removes, in words: `held` on its table, `drawn` kept. */
export function filteredWords(held: number, drawn: number): string {
  if (held === 1) return 'its one row is filtered out';
  if (drawn === 0) return `all ${numberText(held)} rows are filtered out`;
  return `${numberText(held - drawn)} of ${numberText(held)} rows are filtered out`;
}

/** How many of a phrase's rows the dashboard's hover reaches, in words — or `undefined` when none are. "all" by the hover owner's rule. */
export function pointedWords(h: MarkHover): string | undefined {
  const look = hoverAttrs(h)['data-hovered'];
  if (look === undefined) return undefined;
  if (h.rows === 1) return h.partly === undefined ? 'its one row is pointed at' : 'its one row is pointed at only in part';
  if (look === 'all') return `all ${numberText(h.rows)} rows of this phrase are pointed at`;
  return `${numberText(h.hovered)} of ${numberText(h.rows)} rows of this phrase are pointed at${h.partly === undefined ? '' : `, ${numberText(h.partly)} of them only in part`}`;
}
